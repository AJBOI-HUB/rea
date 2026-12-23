import type {
  NativeDownloadEvent,
  NativeDownloadRequest,
} from "../../modules/aj-native";
import type { DownloadRecord, Repository } from "../db/repository";
import { downloadBlocker } from "../domain/access";
import { trackFromImport, type ImportedFile } from "../domain/imported";
import type { Track } from "../domain/types";

export type DownloadNative = {
  enqueueDownload(request: NativeDownloadRequest): Promise<boolean>;
  pauseDownload(id: string): Promise<boolean>;
  cancelDownload(id: string, fileName: string): Promise<boolean>;
  activeDownloads(): Promise<string[]>;
  listFiles(): Promise<Record<string, number>>;
  probeFile(name: string): Promise<number | null>;
  deleteFiles(names: string[]): Promise<void>;
};

export type Connection = "none" | "wifi" | "mobile";
export type StartResult = "started" | "waiting" | "exists" | "blocked";
export type Records = Record<string, DownloadRecord>;

const IN_FLIGHT = new Set(["queued", "running"]);

/**
 * Owns what the app believes about downloads. The native engine moves bytes and
 * checks files; this keeps the permanent record and applies the user's rules.
 */
export class DownloadManager {
  private records: Records = {};
  private connection: Connection = "wifi";
  private wifiOnly = false;

  constructor(
    private readonly native: DownloadNative,
    private readonly repository: Repository,
    private readonly onChange: (records: Records) => void,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Compares saved records with the files that are really on disk, then
   * continues anything the last session left unfinished.
   */
  async restore(): Promise<void> {
    this.records = Object.fromEntries(
      this.repository.downloads().map((record) => [record.track.id, record]),
    );
    const files = await this.native.listFiles();
    const active = new Set(await this.native.activeDownloads());
    for (const record of Object.values(this.records)) {
      const size = files[record.fileName];
      if (record.status === "completed") {
        if (size === undefined) {
          this.update(record, {
            status: "failed",
            errorCode: "missing_file",
            errorMessage:
              record.track.source === "phone"
                ? "The file is no longer on this phone. Add it again."
                : "The file is no longer on this phone. Download it again.",
          });
        }
      } else if (IN_FLIGHT.has(record.status) && !active.has(record.track.id)) {
        const duration =
          size === undefined
            ? null
            : await this.native.probeFile(record.fileName);
        if (size !== undefined && duration !== null) {
          this.complete(record, size, duration, null);
        } else {
          await this.launch(record);
        }
      }
    }
    await this.removeStrays(files);
    this.publish();
  }

  /** Deletes files that no record points to, such as after a crash. */
  private async removeStrays(files: Record<string, number>): Promise<void> {
    const known = Object.values(this.records).flatMap((record) => [
      record.fileName,
      `${record.fileName}.part`,
      `${record.fileName}.etag`,
      `${record.fileName}.art`,
    ]);
    const strays = Object.keys(files).filter((name) => !known.includes(name));
    if (strays.length > 0) await this.native.deleteFiles(strays);
  }

  async start(track: Track): Promise<StartResult> {
    if (downloadBlocker(track) !== null) return "blocked";
    const existing = this.records[track.id];
    if (existing && existing.status !== "failed") {
      if (existing.status === "paused") await this.resume(track.id);
      return "exists";
    }
    const record: DownloadRecord = {
      track,
      status: "queued",
      fileName: existing?.fileName ?? fileNameFor(track),
      artworkFile: null,
      bytes: existing?.bytes ?? 0,
      total: existing?.total || (track.sizeBytes ?? 0),
      durationMs: null,
      errorCode: null,
      errorMessage: null,
      createdAt: this.now(),
      completedAt: null,
    };
    this.records = { ...this.records, [track.id]: record };
    return this.launch(record);
  }

  /** Records a file the listener added themselves. False if it's already here. */
  addImported(file: ImportedFile, displayName: string): boolean {
    const track = trackFromImport(file, displayName);
    if (this.records[track.id]?.status === "completed") return false;
    const at = this.now();
    this.update(
      {
        track,
        status: "completed",
        fileName: file.fileName,
        artworkFile: file.artworkFile,
        bytes: file.bytes,
        total: file.bytes,
        durationMs: file.durationMs || null,
        errorCode: null,
        errorMessage: null,
        createdAt: at,
        completedAt: at,
      },
      {},
    );
    this.repository.addHistory(track, "added", at);
    return true;
  }

  async startAll(tracks: Track[]): Promise<number> {
    let started = 0;
    for (const track of tracks) {
      const result = await this.start(track);
      if (result === "started" || result === "waiting") started++;
    }
    return started;
  }

  private mayTransfer = () => !this.wifiOnly || this.connection === "wifi";

  private async launch(record: DownloadRecord): Promise<StartResult> {
    const { track } = record;
    if (!this.mayTransfer()) {
      this.update(record, {
        status: "waiting",
        errorCode: null,
        errorMessage: null,
      });
      return "waiting";
    }
    this.update(record, {
      status: "queued",
      errorCode: null,
      errorMessage: null,
    });
    try {
      await this.native.enqueueDownload({
        id: track.id,
        url: track.downloadUrl!,
        fileName: record.fileName,
        title: track.title,
        md5: track.md5,
        artworkUrl: track.artworkUrl,
      });
      return "started";
    } catch {
      this.update(this.records[track.id] ?? record, {
        status: "failed",
        errorCode: "unknown",
        errorMessage: "The download couldn't be started. Try again.",
      });
      return "blocked";
    }
  }

  async pause(id: string): Promise<void> {
    const record = this.records[id];
    if (!record) return;
    if (record.status === "waiting") this.update(record, { status: "paused" });
    else await this.native.pauseDownload(id);
  }

  async resume(id: string): Promise<void> {
    const record = this.records[id];
    if (!record || downloadBlocker(record.track) !== null) return;
    if (["paused", "failed", "waiting"].includes(record.status))
      await this.launch(record);
  }

  async cancel(id: string): Promise<void> {
    const record = this.records[id];
    if (!record || record.status === "completed") return;
    await this.native.cancelDownload(id, record.fileName);
  }

  /** Permanently deletes finished or failed downloads from the phone. */
  async remove(ids: string[]): Promise<void> {
    const records = ids
      .map((id) => this.records[id])
      .filter((record) => record !== undefined);
    for (const record of records) {
      if (IN_FLIGHT.has(record.status))
        await this.native.cancelDownload(record.track.id, record.fileName);
    }
    await this.native.deleteFiles(
      records.flatMap((record) => [record.fileName, `${record.fileName}.art`]),
    );
    const next = { ...this.records };
    for (const { track, status } of records) {
      delete next[track.id];
      this.repository.removeDownload(track.id);
      if (status === "completed")
        this.repository.addHistory(track, "deleted", this.now());
    }
    this.records = next;
    this.publish();
  }

  /** Applies connection changes: hold on mobile data, continue when allowed. */
  async setConditions(
    connection: Connection,
    wifiOnly: boolean,
  ): Promise<void> {
    const cameOnline = this.connection === "none" && connection !== "none";
    this.connection = connection;
    this.wifiOnly = wifiOnly;
    for (const record of Object.values(this.records)) {
      const id = record.track.id;
      if (!this.mayTransfer()) {
        if (connection !== "none" && IN_FLIGHT.has(record.status)) {
          this.update(record, { status: "waiting" });
          await this.native.pauseDownload(id);
        }
      } else if (
        record.status === "waiting" ||
        (cameOnline &&
          record.status === "failed" &&
          record.errorCode === "network")
      ) {
        await this.launch(record);
      }
    }
  }

  handle(event: NativeDownloadEvent): void {
    const record = this.records[event.id];
    if (!record) return;
    const bytes = event.bytes ?? record.bytes;
    const total = event.total || record.total;
    switch (event.status) {
      case "queued":
      case "running": {
        if (record.status === "waiting") return;
        const changed = record.status !== event.status;
        this.update(record, { status: event.status, bytes, total }, changed);
        return;
      }
      case "paused":
        this.update(record, {
          // A pause we asked for ourselves is still waiting for Wi-Fi.
          status: record.status === "waiting" ? "waiting" : "paused",
          bytes,
          total,
        });
        return;
      case "completed":
        this.complete(
          record,
          bytes,
          event.durationMs ?? 0,
          event.artworkFile ?? null,
        );
        return;
      case "failed":
        this.update(record, {
          status: "failed",
          bytes,
          total,
          errorCode: event.errorCode ?? "unknown",
          errorMessage: event.errorMessage ?? "The download failed.",
        });
        this.repository.addHistory(
          record.track,
          "failed",
          this.now(),
          event.errorMessage ?? null,
        );
        return;
      case "cancelled": {
        const next = { ...this.records };
        delete next[event.id];
        this.records = next;
        this.repository.removeDownload(event.id);
        this.repository.addHistory(record.track, "cancelled", this.now());
        this.publish();
      }
    }
  }

  private complete(
    record: DownloadRecord,
    size: number,
    durationMs: number,
    artworkFile: string | null,
  ): void {
    this.update(record, {
      status: "completed",
      bytes: size,
      total: size,
      durationMs: durationMs || record.track.durationMs,
      artworkFile,
      errorCode: null,
      errorMessage: null,
      completedAt: this.now(),
    });
    this.repository.addHistory(record.track, "completed", this.now());
  }

  /** Progress ticks stay in memory; only status changes reach the database. */
  private update(
    record: DownloadRecord,
    changes: Partial<DownloadRecord>,
    persist = true,
  ): void {
    const next = { ...record, ...changes };
    this.records = { ...this.records, [record.track.id]: next };
    if (persist) this.repository.saveDownload(next);
    this.publish();
  }

  private publish(): void {
    this.onChange(this.records);
  }
}

/** Unique and safe on any file system, whatever the source calls the file. */
export function fileNameFor(track: Track): string {
  let a = 0x811c9dc5;
  let b = 0x41c6ce57;
  for (let index = 0; index < track.id.length; index++) {
    const code = track.id.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x5f356495);
  }
  const hash = [a, b]
    .map((part) => (part >>> 0).toString(16).padStart(8, "0"))
    .join("");
  const extension = /^[a-z0-9]{2,5}$/.test(track.fileExtension)
    ? track.fileExtension
    : "mp3";
  return `${track.source}-${hash}.${extension}`;
}
