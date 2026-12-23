import axios from 'axios';
import RNFS from 'react-native-fs';
import {base64ToBytes, bytesToBase64} from '../../utils/base64';
import {verifyDownloadedFile} from '../../utils/audioFormats';
import {DownloadError} from './downloadEngine';
import type {DownloadJob} from '../../types/download';
import type {
  DownloadProgress,
  DownloadResult,
  DownloadTransport,
  VerificationOutcome,
} from './downloadEngine';
import {ensureDownloadsDirectory, removeFile, statFile, trackFilePath} from './storagePaths';

const CHUNK_SIZE = 512 * 1024;
const MAX_FILE_BYTES = 300 * 1024 * 1024;
const USER_AGENT = 'AJStudio/1.0 (Android; music.discovery)';

interface ProbeResult {
  totalBytes?: number;
  acceptsRanges: boolean;
}

/**
 * Resumable HTTP transport for legal catalogue downloads.
 *
 * Uses HTTP Range requests so a paused download continues from the exact byte
 * it stopped at (including after an app restart) and progress is byte-accurate.
 * Files are written through react-native-fs in bounded 512 KiB chunks, so
 * memory stays flat even for long FLAC tracks.
 */
export class HttpRangeTransport implements DownloadTransport {
  readonly supportsPauseResume = true;
  private readonly controllers = new Map<string, AbortController>();

  async start(job: DownloadJob, onProgress: (progress: DownloadProgress) => void): Promise<DownloadResult> {
    return this.download(job, onProgress);
  }

  async resume(job: DownloadJob, onProgress: (progress: DownloadProgress) => void): Promise<DownloadResult> {
    return this.download(job, onProgress);
  }

  async pause(job: DownloadJob): Promise<void> {
    const controller = this.controllers.get(job.id);
    if (controller) {
      controller.abort();
      this.controllers.delete(job.id);
    }
  }

  async cancel(job: DownloadJob): Promise<void> {
    await this.pause(job);
    const paths = new Set([job.path, job.partialPath].filter(Boolean) as string[]);
    for (const path of paths) await removeFile(path);
  }

  async verify(job: DownloadJob): Promise<VerificationOutcome> {
    const path = job.path ?? job.partialPath;
    if (!path) {
      return {valid: false, sizeBytes: 0, reason: 'No file path recorded for this download'};
    }
    const stat = await statFile(path);
    if (!stat.exists) {
      return {valid: false, sizeBytes: 0, reason: 'Downloaded file does not exist on disk'};
    }
    let header: Uint8Array | undefined;
    try {
      const base64 = await RNFS.read(path, 64, 0, 'base64');
      header = base64ToBytes(base64);
    } catch {
      header = undefined;
    }
    const result = verifyDownloadedFile({
      sizeBytes: stat.size,
      header,
      expectedFormat: job.track.download?.format,
      expectedSizeBytes: job.track.download?.sizeBytes,
    });
    return {
      valid: result.valid,
      sizeBytes: stat.size,
      format: result.format,
      reason: result.reason,
    };
  }

  async remove(path: string): Promise<void> {
    await removeFile(path);
  }

  private async download(
    job: DownloadJob,
    onProgress: (progress: DownloadProgress) => void,
  ): Promise<DownloadResult> {
    const url = job.track.download?.url;
    if (!url) {
      throw new DownloadError('This track has no download URL', false, 'NO_URL');
    }
    await ensureDownloadsDirectory();
    const path = job.path ?? trackFilePath(job.track);
    job.path = path;
    job.partialPath = path;

    const existing = await statFile(path);
    let offset = existing.exists ? existing.size : 0;

    const probe = await this.probe(url);
    if (offset > 0 && !probe.acceptsRanges) {
      // Server cannot resume — restart from zero rather than corrupting the file.
      await removeFile(path);
      offset = 0;
    }
    let totalBytes = probe.totalBytes;
    if (totalBytes && offset > totalBytes) {
      await removeFile(path);
      offset = 0;
    }

    onProgress({bytesWritten: offset, totalBytes});

    if (totalBytes && offset >= totalBytes) {
      return {path, sizeBytes: totalBytes};
    }

    let nextOffset = offset;
    let guard = 0;
    while (guard < 10_000) {
      guard += 1;
      if (totalBytes != null && nextOffset >= totalBytes) break;

      const controller = new AbortController();
      this.controllers.set(job.id, controller);
      const end = totalBytes == null ? undefined : Math.min(nextOffset + CHUNK_SIZE - 1, totalBytes - 1);
      const rangeHeader = probe.acceptsRanges
        ? `bytes=${nextOffset}-${end == null ? '' : end}`
        : undefined;

      let response;
      try {
        response = await axios.get<ArrayBuffer>(url, {
          responseType: 'arraybuffer',
          timeout: 120_000,
          signal: controller.signal,
          headers: {
            'User-Agent': USER_AGENT,
            Accept: 'audio/*,*/*;q=0.8',
            ...(rangeHeader ? {Range: rangeHeader} : {}),
          },
          validateStatus: status => status === 200 || status === 206,
        });
      } catch (error) {
        this.controllers.delete(job.id);
        const axiosError = error as {code?: string; message?: string};
        if (axiosError.code === 'ERR_CANCELED' || axiosError.code === 'ECONNABORTED') {
          throw new DownloadError('Download paused', true, 'PAUSED');
        }
        throw new DownloadError(
          `Network error: ${axiosError.message ?? 'connection failed'}`,
          true,
          'NETWORK',
        );
      } finally {
        this.controllers.delete(job.id);
      }

      const bytes = new Uint8Array(response.data);
      if (bytes.length === 0) {
        if (totalBytes != null && nextOffset >= totalBytes) break;
        throw new DownloadError('Server returned an empty response', true, 'EMPTY');
      }
      if (bytes.length > MAX_FILE_BYTES) {
        throw new DownloadError('File exceeds the 300 MB download limit', false, 'TOO_LARGE');
      }

      if (response.status === 200 && nextOffset > 0) {
        // Server ignored the Range header and sent the whole file again.
        await removeFile(path);
        nextOffset = 0;
      }

      const contentRange = String(response.headers['content-range'] ?? '');
      const match = /\/(\d+)\s*$/.exec(contentRange);
      if (match) totalBytes = Number(match[1]);
      else if (totalBytes == null && response.headers['content-length'] != null) {
        totalBytes = nextOffset + Number(response.headers['content-length']);
      }

      await this.writeChunk(path, nextOffset, bytes);
      nextOffset += bytes.length;
      onProgress({bytesWritten: nextOffset, totalBytes});

      if (!probe.acceptsRanges || response.status === 200) break;
      if (totalBytes != null && nextOffset >= totalBytes) break;
    }

    const stat = await statFile(path);
    if (!stat.exists || stat.size === 0) {
      throw new DownloadError('Download finished but no file was written', true, 'NO_FILE');
    }
    return {path, sizeBytes: stat.size};
  }

  private async writeChunk(path: string, offset: number, bytes: Uint8Array): Promise<void> {
    const exists = await RNFS.exists(path);
    if (!exists) {
      await RNFS.write(path, '', -1, 'base64');
    }
    await RNFS.write(path, bytesToBase64(bytes), offset, 'base64');
  }

  private async probe(url: string): Promise<ProbeResult> {
    try {
      const head = await axios.head(url, {
        timeout: 15_000,
        validateStatus: () => true,
        headers: {'User-Agent': USER_AGENT},
        maxRedirects: 5,
      });
      const total = Number(head.headers['content-length']);
      const acceptsRanges = /bytes/i.test(String(head.headers['accept-ranges'] ?? ''));
      if (head.status >= 200 && head.status < 400) {
        return {
          totalBytes: Number.isFinite(total) && total > 0 ? total : undefined,
          acceptsRanges,
        };
      }
    } catch {
      // Some catalogues block HEAD — fall through to a 1-byte range probe.
    }

    try {
      const response = await axios.get<ArrayBuffer>(url, {
        headers: {'User-Agent': USER_AGENT, Range: 'bytes=0-0'},
        responseType: 'arraybuffer',
        timeout: 15_000,
        validateStatus: () => true,
      });
      const contentRange = String(response.headers['content-range'] ?? '');
      const match = /\/(\d+)\s*$/.exec(contentRange);
      return {
        totalBytes: match ? Number(match[1]) : undefined,
        acceptsRanges: response.status === 206,
      };
    } catch {
      return {acceptsRanges: false};
    }
  }
}
