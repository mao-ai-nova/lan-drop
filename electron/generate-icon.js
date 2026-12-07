'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SIZE = 256;

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectCoverage(x, y, left, top, right, bottom, radius) {
  const cx = Math.max(left + radius, Math.min(right - radius, x));
  const cy = Math.max(top + radius, Math.min(bottom - radius, y));
  const d = Math.hypot(x - cx, y - cy) - radius;
  return Math.max(0, Math.min(1, 0.5 - d));
}

function renderIconRgba() {
  const raw = Buffer.alloc(SIZE * (1 + SIZE * 4));
  const pad = 12;
  const radius = 52;

  for (let y = 0; y < SIZE; y++) {
    const rowStart = y * (1 + SIZE * 4);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < SIZE; x++) {
      const idx = rowStart + 1 + x * 4;
      const bgAlpha = roundedRectCoverage(x + 0.5, y + 0.5, pad, pad, SIZE - pad, SIZE - pad, radius);
      if (bgAlpha <= 0) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Smooth blue-indigo gradient (#3b82f6 -> #1d4ed8)
      const g = (x + y) / (2 * SIZE);
      let r = Math.round(59 * (1 - g) + 29 * g);
      let gr = Math.round(130 * (1 - g) + 78 * g);
      let b = Math.round(246 * (1 - g) + 216 * g);

      // Subtle inner highlight ring
      const dRing = Math.min(
        distToSegment(x + 0.5, y + 0.5, 128, 62, 128, 152),
        distToSegment(x + 0.5, y + 0.5, 128, 60, 90, 98),
        distToSegment(x + 0.5, y + 0.5, 128, 60, 166, 98)
      );
      const arrowCov = Math.max(0, Math.min(1, 9.5 - dRing));

      // Rounded base tray box: [62..194, 156..198]
      const trayOuter = roundedRectCoverage(x + 0.5, y + 0.5, 60, 156, 196, 198, 14);
      const trayInner = roundedRectCoverage(x + 0.5, y + 0.5, 74, 170, 182, 184, 5);
      const trayCov = Math.max(0, trayOuter - trayInner);

      // Small indicator dot inside tray
      const dotDist = Math.hypot(x + 0.5 - 90, y + 0.5 - 177);
      const dotCov = Math.max(0, Math.min(1, 6.2 - dotDist));

      const fgCov = Math.max(arrowCov, trayCov, dotCov);
      r = Math.round(r * (1 - fgCov) + 255 * fgCov);
      gr = Math.round(gr * (1 - fgCov) + 255 * fgCov);
      b = Math.round(b * (1 - fgCov) + 255 * fgCov);

      raw[idx] = r;
      raw[idx + 1] = gr;
      raw[idx + 2] = b;
      raw[idx + 3] = Math.round(bgAlpha * 255);
    }
  }
  return raw;
}

function buildPng() {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = renderIconRgba();
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function buildIcoFromPng(pngBuf) {
  // Standard ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes) encapsulating 256x256 PNG
  const header = Buffer.alloc(6 + 16);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(1, 4); // count = 1

  header[6] = 0; // width 0 means 256
  header[7] = 0; // height 0 means 256
  header[8] = 0; // color palette
  header[9] = 0; // reserved
  header.writeUInt16LE(1, 10); // color planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(pngBuf.length, 14);
  header.writeUInt32LE(22, 18); // offset of image data

  return Buffer.concat([header, pngBuf]);
}

function main() {
  const assetsDir = path.resolve(__dirname, '..', 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });
  const pngBuf = buildPng();
  const icoBuf = buildIcoFromPng(pngBuf);
  fs.writeFileSync(path.join(assetsDir, 'icon.png'), pngBuf);
  fs.writeFileSync(path.join(assetsDir, 'icon.ico'), icoBuf);
  console.log('Generated assets/icon.png and assets/icon.ico');
}

if (require.main === module) {
  main();
}
