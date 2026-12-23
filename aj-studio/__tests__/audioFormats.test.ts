import {
  detectAudioFormat,
  normalizeFormat,
  verifyDownloadedFile,
} from '../src/utils/audioFormats';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('detectAudioFormat', () => {
  it('detects MP3 via ID3 tag and MPEG frame sync', () => {
    expect(detectAudioFormat(bytes(0x49, 0x44, 0x33, 0x04))).toBe('mp3');
    expect(detectAudioFormat(bytes(0xff, 0xfb, 0x90, 0x00))).toBe('mp3');
    expect(detectAudioFormat(bytes(0xff, 0xf3, 0x90, 0x00))).toBe('mp3');
  });

  it('detects FLAC, OGG, WAV, M4A, AAC, APE, WV and AMR', () => {
    expect(detectAudioFormat(new Uint8Array([0x66, 0x4c, 0x61, 0x43]))).toBe('flac');
    expect(detectAudioFormat(new Uint8Array([0x4f, 0x67, 0x67, 0x53]))).toBe('ogg');
    expect(
      detectAudioFormat(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45])),
    ).toBe('wav');
    expect(detectAudioFormat(new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70]))).toBe('m4a');
    expect(detectAudioFormat(bytes(0xff, 0xf1, 0x50, 0x80))).toBe('aac');
    expect(detectAudioFormat(new Uint8Array([0x4d, 0x41, 0x43, 0x20]))).toBe('ape');
    expect(detectAudioFormat(new Uint8Array([0x77, 0x76, 0x70, 0x6b]))).toBe('wv');
    expect(detectAudioFormat(new Uint8Array([0x23, 0x21, 0x41, 0x4d, 0x52]))).toBe('amr');
  });

  it('rejects HTML and unknown payloads', () => {
    expect(detectAudioFormat(new TextEncoder().encode('<!DOCTYPE html><html>'))).toBeNull();
    expect(detectAudioFormat(bytes(0, 0, 0))).toBeNull();
  });
});

describe('normalizeFormat', () => {
  it('maps MIME types and extensions', () => {
    expect(normalizeFormat('audio/mpeg')).toBe('mp3');
    expect(normalizeFormat('.MP3')).toBe('mp3');
    expect(normalizeFormat('audio/mp4')).toBe('m4a');
    expect(normalizeFormat('oga')).toBe('ogg');
    expect(normalizeFormat('zip')).toBeNull();
  });
});

describe('verifyDownloadedFile', () => {
  const header = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0, 0, 0, 0, 0, 0, 0, 0]);

  it('accepts a real MP3 with the expected size', () => {
    const result = verifyDownloadedFile({
      sizeBytes: 5_000_000,
      header,
      expectedFormat: 'mp3',
      expectedSizeBytes: 5_000_000,
    });
    expect(result.valid).toBe(true);
    expect(result.format).toBe('mp3');
  });

  it('rejects an empty file', () => {
    const result = verifyDownloadedFile({sizeBytes: 0, header});
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('empty');
  });

  it('rejects a truncated file', () => {
    const result = verifyDownloadedFile({sizeBytes: 120, header});
    expect(result.valid).toBe(false);
  });

  it('rejects a size mismatch beyond tolerance', () => {
    const result = verifyDownloadedFile({
      sizeBytes: 1_000_000,
      header,
      expectedSizeBytes: 5_000_000,
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Size mismatch');
  });

  it('rejects a non-audio payload', () => {
    const html = new TextEncoder().encode('<html><body>Access denied</body></html>');
    const result = verifyDownloadedFile({sizeBytes: 100_000, header: html});
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('audio container');
  });

  it('rejects a format mismatch', () => {
    const flac = new Uint8Array([0x66, 0x4c, 0x61, 0x43, 0, 0, 0, 0, 0, 0, 0, 0]);
    const result = verifyDownloadedFile({
      sizeBytes: 3_000_000,
      header: flac,
      expectedFormat: 'mp3',
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Format mismatch');
  });

  it('tolerates a small size drift within 2%', () => {
    const result = verifyDownloadedFile({
      sizeBytes: 5_040_000,
      header,
      expectedSizeBytes: 5_000_000,
    });
    expect(result.valid).toBe(true);
  });
});
