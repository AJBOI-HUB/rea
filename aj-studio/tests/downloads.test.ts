import type { NativeDownloadRequest } from "../modules/aj-native";
import { Repository } from "../src/db/repository";
import {
  DownloadManager,
  fileNameFor,
  type DownloadNative,
  type Records,
} from "../src/downloads/manager";
import { openTestDatabase } from "./support/database";
import { previewTrack, track } from "./support/track";

function setUp() {
  const repository = new Repository(openTestDatabase());
  const requests: NativeDownloadRequest[] = [];
  const files: Record<string, number> = {};
  const active = new Set<string>();
  const paused: string[] = [];
  const native: DownloadNative = {
    enqueueDownload: async (request) => {
      requests.push(request);
      active.add(request.id);
      return true;
    },
    pauseDownload: async (id) => {
      paused.push(id);
      return active.delete(id);
    },
    cancelDownload: async (id) => active.delete(id),
    activeDownloads: async () => [...active],
    listFiles: async () => ({ ...files }),
    probeFile: async (name) => (name in files ? 60_000 : null),
    deleteFiles: async (names) => {
      for (const name of names) delete files[name];
    },
  };
  let records: Records = {};
  const launch = () =>
    new DownloadManager(native, repository, (next) => (records = next));
  return {
    repository,
    requests,
    files,
    active,
    paused,
    launch,
    manager: launch(),
    record: (id: string) => records[`archive:test/${id}`],
    count: () => Object.keys(records).length,
  };
}

const ID = "archive:test/a";

test("a download goes from queued to completed and is recorded", async () => {
  const { manager, record, repository, requests } = setUp();
  expect(await manager.start(track("a"))).toBe("started");
  expect(requests[0]).toMatchObject({ url: track("a").downloadUrl });
  manager.handle({ id: ID, status: "running", bytes: 500, total: 1000 });
  expect(record("a")).toMatchObject({ status: "running", bytes: 500 });
  manager.handle({ id: ID, status: "completed", bytes: 1000, durationMs: 5 });
  expect(repository.downloads()[0]).toMatchObject({
    status: "completed",
    bytes: 1000,
    durationMs: 5,
  });
  expect(repository.history()[0]).toMatchObject({ event: "completed" });
});

const OWN = {
  fileName: "phone-abc.mp3",
  md5: "abc",
  bytes: 900,
  durationMs: 5000,
  title: "Song",
  artist: "Singer",
  album: null,
  genre: null,
  year: null,
  artworkFile: null,
};

test("a song added from the phone is kept once and survives a restart", async () => {
  const { manager, repository, files, launch, count } = setUp();
  files["phone-abc.mp3"] = 900;
  expect(manager.addImported(OWN, "x.mp3")).toBe(true);
  expect(manager.addImported(OWN, "copy.mp3")).toBe(false);
  expect(repository.history().map((entry) => entry.event)).toEqual(["added"]);
  await launch().restore();
  expect(count()).toBe(1);
  expect(files["phone-abc.mp3"]).toBe(900);
  expect(repository.downloads()[0]).toMatchObject({
    status: "completed",
    track: { id: "phone:abc", source: "phone", title: "Song" },
  });
});

test("a lost added song is reported, never downloaded, and can be added again", async () => {
  const { manager, repository, requests, launch } = setUp();
  manager.addImported(OWN, "x.mp3");
  const next = launch();
  await next.restore();
  expect(repository.downloads()[0]).toMatchObject({
    status: "failed",
    errorMessage: "The file is no longer on this phone. Add it again.",
  });
  await next.resume("phone:abc");
  expect(await next.start(repository.downloads()[0]!.track)).toBe("blocked");
  expect(requests).toHaveLength(0);
  expect(next.addImported(OWN, "x.mp3")).toBe(true);
  expect(repository.downloads()[0]).toMatchObject({ status: "completed" });
});

test("preview-only tracks never reach the downloader", async () => {
  const { manager, requests, count } = setUp();
  expect(await manager.start(previewTrack("a"))).toBe("blocked");
  expect(await manager.startAll([previewTrack("b"), track("c")])).toBe(1);
  expect(requests.map((r) => r.id)).toEqual(["archive:test/c"]);
  expect(count()).toBe(1);
});

test("the same track is not downloaded twice", async () => {
  const { manager, requests } = setUp();
  await manager.start(track("a"));
  expect(await manager.start(track("a"))).toBe("exists");
  manager.handle({ id: ID, status: "completed", bytes: 1 });
  expect(await manager.start(track("a"))).toBe("exists");
  expect(requests).toHaveLength(1);
});

test("a failure keeps its message and can be retried", async () => {
  const { manager, record, requests } = setUp();
  await manager.start(track("a"));
  manager.handle({
    id: ID,
    status: "failed",
    errorCode: "not_found",
    errorMessage: "The source no longer has this file.",
  });
  expect(record("a")).toMatchObject({
    status: "failed",
    errorMessage: "The source no longer has this file.",
  });
  await manager.resume(ID);
  expect(record("a")).toMatchObject({ status: "queued", errorMessage: null });
  expect(requests).toHaveLength(2);
  expect(requests[1]!.fileName).toBe(requests[0]!.fileName);
});

test("cancelling removes the record", async () => {
  const { manager, count, repository } = setUp();
  await manager.start(track("a"));
  await manager.cancel(ID);
  manager.handle({ id: ID, status: "cancelled" });
  expect(count()).toBe(0);
  expect(repository.downloads()).toEqual([]);
});

test("after a restart, files decide what is really downloaded", async () => {
  const context = setUp();
  const { manager, files, active, launch, requests, record } = context;
  for (const name of ["a", "b", "c", "d"]) await manager.start(track(name));
  manager.handle({ id: ID, status: "completed", bytes: 7 });
  manager.handle({ id: "archive:test/b", status: "completed", bytes: 7 });
  files[fileNameFor(track("a"))] = 7;
  // b's file vanished, c finished while the app was closed, d was cut off.
  files[fileNameFor(track("c"))] = 9;
  files[`${fileNameFor(track("d"))}.part`] = 3;
  files["stray.mp3"] = 1;
  active.clear();
  requests.length = 0;

  await launch().restore();
  expect(record("a")).toMatchObject({ status: "completed" });
  expect(record("b")).toMatchObject({
    status: "failed",
    errorCode: "missing_file",
  });
  expect(record("c")).toMatchObject({ status: "completed", bytes: 9 });
  expect(record("d")).toMatchObject({ status: "queued" });
  expect(requests.map((r) => r.id)).toEqual(["archive:test/d"]);
  expect(Object.keys(files)).not.toContain("stray.mp3");
  expect(Object.keys(files)).toContain(`${fileNameFor(track("d"))}.part`);
});

test("Wi-Fi only holds downloads on mobile data and continues later", async () => {
  const { manager, record, paused, requests } = setUp();
  await manager.start(track("a"));
  await manager.setConditions("mobile", true);
  manager.handle({ id: ID, status: "paused", bytes: 5 });
  expect(paused).toEqual([ID]);
  expect(record("a")!.status).toBe("waiting");
  expect(await manager.start(track("b"))).toBe("waiting");
  await manager.setConditions("wifi", true);
  expect(record("a")!.status).toBe("queued");
  expect(requests).toHaveLength(3);
});

test("downloads stopped by a dead connection retry when it returns", async () => {
  const { manager, record } = setUp();
  await manager.start(track("a"));
  await manager.setConditions("none", false);
  manager.handle({ id: ID, status: "failed", errorCode: "network" });
  await manager.setConditions("mobile", false);
  expect(record("a")!.status).toBe("queued");
});

test("deleting removes files and records", async () => {
  const { manager, files, repository } = setUp();
  await manager.start(track("a"));
  files[fileNameFor(track("a"))] = 7;
  manager.handle({ id: ID, status: "completed", bytes: 7 });
  await manager.remove([ID]);
  expect(files).toEqual({});
  expect(repository.downloads()).toEqual([]);
  expect(repository.history()[0]).toMatchObject({ event: "deleted" });
});

test("file names are safe and unique whatever the source sends", () => {
  const names = ["a", "b", "../../etc/passwd", "ш л я"].map((id) =>
    fileNameFor(track(id, { fileExtension: "../sh" })),
  );
  expect(new Set(names).size).toBe(4);
  for (const name of names) expect(name).toMatch(/^archive-[0-9a-f]{16}\.mp3$/);
});
