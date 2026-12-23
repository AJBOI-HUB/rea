/**
 * Real, offline verification of downloaded audio files.
 *
 * After a download finishes we read the file header and check for a known audio
 * container signature plus the byte length reported by the file system. This
 * prevents HTML error pages, truncated transfers and 0-byte files from being
 * registered as playable music.
 */

export type DetectedFormat = 'mp3' | 'flac' | 'ogg' | 'wav' | 'm4a' | 'aac' | 'amr' | 'ape' | 'wv';

export const AUDIO_FORMAT_EXTENSIONS: Record<DetectedFormat, string> = {
  mp3: 'mp3',
  flac: 'flac',
  ogg: 'ogg',
  wav: 'wav',
  m4a: 'm4a',
  aac: 'aac',
  amr: 'amr',
  ape: 'ape',
  wv: 'wv',
};

export function normalizeFormat(input?: string | null): DetectedFormat | null {
  if (!input) return null;
  const cleaned = input.trim().toLowerCase().replace(/^\./, '').split(';')[0];
  if (
    cleaned === 'mpeg' ||
    cleaned === 'mpga' ||
    cleaned === 'mp3' ||
    cleaned === 'audio/mpeg' ||
    cleaned === 'audio/mp3'
  ) {
    return 'mp3';
  }
  if (
    cleaned === 'mp4' ||
    cleaned === 'm4a' ||
    cleaned === 'm4b' ||
    cleaned === 'x-m4a' ||
    cleaned === 'audio/mp4' ||
    cleaned === 'audio/x-m4a'
  ) {
    return 'm4a';
  }
  if (
    cleaned === 'oga' ||
    cleaned === 'opus' ||
    cleaned === 'speex' ||
    cleaned === 'ogg' ||
    cleaned === 'audio/ogg'
  ) {
    return 'ogg';
  }
  if (cleaned === 'wave' || cleaned === 'wav' || cleaned === 'x-wav' || cleaned === 'audio/wav') {
    return 'wav';
  }
  if (cleaned === 'aac' || cleaned === 'adts' || cleaned === 'audio/aac') return 'aac';
  if (cleaned === 'flac' || cleaned === 'audio/flac') return 'flac';
  return (Object.keys(AUDIO_FORMAT_EXTENSIONS) as DetectedFormat[]).includes(
    cleaned as DetectedFormat,
  )
    ? (cleaned as DetectedFormat)
    : null;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const byte = bytes[start + i];
    if (byte === undefined) return out;
    out += String.fromCharCode(byte);
  }
  return out;
}

function at(bytes: Uint8Array, offset: number, expected: number[]): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}

export function detectAudioFormat(header: Uint8Array): DetectedFormat | null {
  if (!header || header.length < 4) return null;

  if (ascii(header, 0, 3) === 'ID3') return 'mp3';
  if (at(header, 0, [0xff, 0xfb]) || at(header, 0, [0xff, 0xf3]) || at(header, 0, [0xff, 0xf2])) {
    return 'mp3';
  }
  if (ascii(header, 0, 4) === 'fLaC') return 'flac';
  if (ascii(header, 0, 4) === 'OggS') return 'ogg';
  if (ascii(header, 0, 4) === 'RIFF' && ascii(header, 8, 4) === 'WAVE') return 'wav';
  if (ascii(header, 4, 4) === 'ftyp') return 'm4a';
  if (at(header, 0, [0xff, 0xf1]) || at(header, 0, [0xff, 0xf9])) return 'aac';
  if (ascii(header, 0, 3) === 'MAC') return 'ape';
  if (ascii(header, 0, 4) === 'wvpk') return 'wv';
  if (ascii(header, 0, 5) === '#!AMR') return 'amr';
  return null;
}

export interface VerificationInput {
  /** Size reported by the file system. */
  sizeBytes?: number;
  /** First bytes of the file (at least 12 recommended). */
  header?: Uint8Array;
  /** Format the catalogue promised (mp3, flac, ...). */
  expectedFormat?: string;
  /** Size the catalogue promised, when known. */
  expectedSizeBytes?: number;
  /** Allowed size drift (default 2% + 4 KiB). */
  toleranceBytes?: number;
}

export interface VerificationResult {
  valid: boolean;
  format?: DetectedFormat;
  reason?: string;
  sizeBytes?: number;
}

export function verifyDownloadedFile(input: VerificationInput): VerificationResult {
  const {sizeBytes = 0, header, expectedFormat, expectedSizeBytes} = input;

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return {valid: false, reason: 'File is empty (0 bytes)'};
  }
  if (sizeBytes < 1024) {
    return {valid: false, reason: 'File is too small to be audio', sizeBytes};
  }
  if (expectedSizeBytes && expectedSizeBytes > 0) {
    const tolerance =
      input.toleranceBytes ?? Math.max(4096, Math.round(expectedSizeBytes * 0.02));
    if (Math.abs(expectedSizeBytes - sizeBytes) > tolerance) {
      return {
        valid: false,
        reason: `Size mismatch: expected ${expectedSizeBytes} bytes, got ${sizeBytes}`,
        sizeBytes,
      };
    }
  }
  if (!header || header.length < 4) {
    return {valid: false, reason: 'Could not read file header', sizeBytes};
  }
  const detected = detectAudioFormat(header);
  if (!detected) {
    return {valid: false, reason: 'Not a recognised audio container', sizeBytes};
  }
  const expected = normalizeFormat(expectedFormat);
  if (expected && expected !== detected) {
    // m4a files are frequently served as audio/mp4 — treat those as compatible.
    const compatible =
      (expected === 'm4a' && detected === 'm4a') || (expected === 'ogg' && detected === 'ogg');
    if (!compatible) {
      return {
        valid: false,
        reason: `Format mismatch: expected ${expected}, found ${detected}`,
        format: detected,
        sizeBytes,
      };
    }
  }
  return {valid: true, format: detected, sizeBytes};
}
