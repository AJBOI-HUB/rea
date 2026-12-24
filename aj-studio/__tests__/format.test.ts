import {
  formatBytes,
  formatDuration,
  formatProgress,
  formatRelativeTime,
  initials,
  parseIsoDuration,
  pluralize,
  truncate,
} from '../src/utils/format';
import {base64ToBytes, bytesToBase64} from '../src/utils/base64';

describe('format helpers', () => {
  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(3661)).toBe('1:01:01');
    expect(formatDuration(undefined)).toBe('--:--');
  });

  it('parses ISO-8601 durations', () => {
    expect(parseIsoDuration('PT4M13S')).toBe(253);
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('nope')).toBeUndefined();
  });

  it('formats byte sizes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(1_500_000)).toBe('1.4 MB');
    expect(formatBytes(undefined)).toBe('—');
  });

  it('clamps progress', () => {
    expect(formatProgress(50, 100)).toBe(0.5);
    expect(formatProgress(200, 100)).toBe(1);
    expect(formatProgress(10, 0)).toBe(0);
  });

  it('formats relative time', () => {
    const now = 1_000_000;
    expect(formatRelativeTime(now - 30_000, now)).toBe('Just now');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatRelativeTime(now - 3 * 3_600_000, now)).toBe('3h ago');
  });

  it('truncates and derives initials', () => {
    expect(truncate('A very long track title that goes on', 10)).toBe('A very lo…');
    expect(initials('AJ Studio')).toBe('AS');
    expect(initials('Solo')).toBe('SO');
    expect(pluralize(1, 'track')).toBe('1 track');
    expect(pluralize(2, 'track')).toBe('2 tracks');
  });
});

describe('base64', () => {
  it('encodes and decodes round-trip', () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 254, 255, 128, 64]);
    const encoded = bytesToBase64(bytes);
    expect(encoded).toBe('AAECA/7/gEA=');
    expect(Array.from(base64ToBytes(encoded))).toEqual(Array.from(bytes));
  });

  it('decodes text payloads', () => {
    const encoded = bytesToBase64(new TextEncoder().encode('AJ STUDIO'));
    expect(new TextDecoder().decode(base64ToBytes(encoded))).toBe('AJ STUDIO');
  });
});
