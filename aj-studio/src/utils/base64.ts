const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Minimal base64 decoder (Hermes does not guarantee a global atob). */
export function base64ToBytes(value: string): Uint8Array {
  const cleaned = value.replace(/[^A-Za-z0-9+/=]/g, '');
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  const length = Math.floor((cleaned.length * 3) / 4) - padding;
  const bytes = new Uint8Array(Math.max(0, length));
  let byteIndex = 0;
  let buffer = 0;
  let bits = 0;

  for (let i = 0; i < cleaned.length; i += 1) {
    const char = cleaned[i];
    if (char === '=') break;
    const value = ALPHABET.indexOf(char);
    if (value === -1) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[byteIndex] = (buffer >> bits) & 0xff;
      byteIndex += 1;
    }
  }
  return bytes;
}

/** Encodes bytes to base64 without relying on a global btoa. */
export function bytesToBase64(bytes: Uint8Array): string {
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += ALPHABET[(triplet >> 18) & 63];
    output += ALPHABET[(triplet >> 12) & 63];
    output += hasB1 ? ALPHABET[(triplet >> 6) & 63] : '=';
    output += hasB2 ? ALPHABET[triplet & 63] : '=';
  }
  return output;
}
