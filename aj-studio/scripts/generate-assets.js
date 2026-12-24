#!/usr/bin/env node
/**
 * Generates the bundled fallback cover used by the native player.
 * Run: node scripts/generate-assets.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 512;

const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = -1;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = crcTable[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, {level: 9});
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const pixels = Buffer.alloc(SIZE * SIZE * 4, 0);
const set = (x, y, r, g, b, a = 255) => {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  pixels[i] = r;
  pixels[i + 1] = g;
  pixels[i + 2] = b;
  pixels[i + 3] = a;
};

// Background with a soft gold radial glow.
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    const dx = x - SIZE / 2;
    const dy = y - SIZE / 2;
    const distance = Math.sqrt(dx * dx + dy * dy) / (SIZE / 2);
    const glow = Math.max(0, 1 - distance) ** 2;
    set(
      x,
      y,
      Math.round(16 + 42 * glow),
      Math.round(16 + 28 * glow),
      Math.round(19 + 8 * glow),
    );
  }
}

const center = SIZE / 2;
const radius = SIZE * 0.31;
for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    const dx = x - center;
    const dy = y - center;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= radius) {
      const shade = 1 - d / radius;
      set(x, y, 233, 180, 76);
      if (d > radius - 3) set(x, y, 246, 203, 114);
      void shade;
    }
  }
}

// Play triangle (black) and a slim bar to suggest a music player.
const triangle = (x, y) => {
  const ax = center - 34;
  const ay = center - 58;
  const bx = center - 34;
  const by = center + 58;
  const cx = center + 62;
  const cy = center;
  const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(denom) < 1e-6) return false;
  const a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / denom;
  const b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / denom;
  const c = 1 - a - b;
  return a >= 0 && b >= 0 && c >= 0;
};

for (let y = 0; y < SIZE; y += 1) {
  for (let x = 0; x < SIZE; x += 1) {
    if (triangle(x, y)) set(x, y, 7, 7, 8);
  }
}

const outputDir = path.join(__dirname, '..', 'src', 'assets');
fs.mkdirSync(outputDir, {recursive: true});
const outputPath = path.join(outputDir, 'aj-cover.png');
fs.writeFileSync(outputPath, encodePng(SIZE, SIZE, pixels));
console.log(`Wrote ${outputPath}`);
