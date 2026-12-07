'use strict';

/**
 * Pure JavaScript ISO/IEC 18004 QR Code generator (Byte mode, EC Level M, Versions 1-6).
 * Generates crisp SVG with a 4-module quiet zone and zero external dependencies.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_EXP[i + 255] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if ((x & 0x100) !== 0) {
      x ^= 0x11d;
    }
  }
})();

const VERSIONS = [
  { version: 1, size: 21, totalCodewords: 26, dataCodewords: 16, blocks: 1, dataPerBlock: 16, ecPerBlock: 10, maxBytes: 14, alignCoords: [] },
  { version: 2, size: 25, totalCodewords: 44, dataCodewords: 28, blocks: 1, dataPerBlock: 28, ecPerBlock: 16, maxBytes: 26, alignCoords: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, dataCodewords: 44, blocks: 1, dataPerBlock: 44, ecPerBlock: 26, maxBytes: 42, alignCoords: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, dataCodewords: 64, blocks: 2, dataPerBlock: 32, ecPerBlock: 18, maxBytes: 62, alignCoords: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, dataCodewords: 86, blocks: 2, dataPerBlock: 43, ecPerBlock: 24, maxBytes: 84, alignCoords: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, dataCodewords: 108, blocks: 4, dataPerBlock: 27, ecPerBlock: 16, maxBytes: 106, alignCoords: [6, 34] }
];

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const root = GF_EXP[i];
    const next = new Array(poly.length + 1);
    next[0] = poly[0];
    for (let j = 1; j < poly.length; j++) {
      next[j] = poly[j] ^ gfMul(poly[j - 1], root);
    }
    next[poly.length] = gfMul(poly[poly.length - 1], root);
    poly = next;
  }
  return poly;
}

function computeReedSolomon(data, genPoly, ecCount) {
  const rem = new Array(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) {
    rem[i] = data[i] & 0xff;
  }
  for (let i = 0; i < data.length; i++) {
    const factor = rem[i];
    if (factor !== 0) {
      for (let j = 0; j < genPoly.length; j++) {
        rem[i + j] ^= gfMul(genPoly[j], factor);
      }
    }
  }
  return Uint8Array.from(rem.slice(data.length));
}

function selectVersion(byteLen) {
  for (const spec of VERSIONS) {
    if (byteLen <= spec.maxBytes) {
      return spec;
    }
  }
  throw new Error('QR payload exceeds Version 6 EC-M capacity (106 bytes): ' + byteLen);
}

function encodeDataCodewords(payload, spec) {
  const totalBits = spec.dataCodewords * 8;
  const bytes = new Uint8Array(Math.ceil(totalBits / 8));
  let bitLength = 0;

  function appendBits(value, count) {
    for (let i = count - 1; i >= 0; i--) {
      const bit = (value >>> i) & 1;
      if (bit !== 0) {
        bytes[bitLength >>> 3] |= 1 << (7 - (bitLength & 7));
      }
      bitLength++;
    }
  }

  // Byte mode: 0100 + 8-bit length + UTF-8 bytes
  appendBits(0b0100, 4);
  appendBits(payload.length, 8);
  for (let i = 0; i < payload.length; i++) {
    appendBits(payload[i], 8);
  }

  const terminatorLen = Math.min(4, totalBits - bitLength);
  appendBits(0, terminatorLen);

  const rem = bitLength % 8;
  if (rem !== 0) {
    appendBits(0, 8 - rem);
  }

  let padToggle = 0;
  while (bitLength < totalBits) {
    appendBits((padToggle & 1) === 0 ? 0xec : 0x11, 8);
    padToggle++;
  }
  return bytes;
}

function interleaveWithEc(data, spec) {
  const { blocks, dataPerBlock, ecPerBlock, totalCodewords } = spec;
  const dataBlocks = [];
  const ecBlocks = [];
  const genPoly = buildGeneratorPoly(ecPerBlock);

  let offset = 0;
  for (let b = 0; b < blocks; b++) {
    const db = data.slice(offset, offset + dataPerBlock);
    offset += dataPerBlock;
    dataBlocks.push(db);
    ecBlocks.push(computeReedSolomon(db, genPoly, ecPerBlock));
  }

  const out = new Uint8Array(totalCodewords);
  let idx = 0;
  for (let i = 0; i < dataPerBlock; i++) {
    for (let b = 0; b < blocks; b++) {
      out[idx++] = dataBlocks[b][i];
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < blocks; b++) {
      out[idx++] = ecBlocks[b][i];
    }
  }
  return out;
}

function createMatrix(size) {
  return Array.from({ length: size }, () => new Array(size).fill(false));
}

function drawFinder(modules, isFunc, top, left) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      modules[r][c] = dist !== 2 && dist !== 4;
      isFunc[r][c] = true;
    }
  }
}

function drawAlignment(modules, isFunc, centerR, centerC) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      modules[centerR + dr][centerC + dc] = dist !== 1;
      isFunc[centerR + dr][centerC + dc] = true;
    }
  }
}

function drawFunctionPatterns(modules, isFunc, spec) {
  const size = spec.size;
  drawFinder(modules, isFunc, 0, 0);
  drawFinder(modules, isFunc, 0, size - 7);
  drawFinder(modules, isFunc, size - 7, 0);

  for (const r of spec.alignCoords) {
    for (const c of spec.alignCoords) {
      if ((r <= 8 && c <= 8) || (r <= 8 && c >= size - 8) || (r >= size - 8 && c <= 8)) {
        continue;
      }
      drawAlignment(modules, isFunc, r, c);
    }
  }

  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (!isFunc[6][i]) {
      modules[6][i] = dark;
      isFunc[6][i] = true;
    }
    if (!isFunc[i][6]) {
      modules[i][6] = dark;
      isFunc[i][6] = true;
    }
  }

  modules[size - 8][8] = true;
  isFunc[size - 8][8] = true;

  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      isFunc[8][i] = true;
      isFunc[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) {
    isFunc[8][i] = true;
  }
  for (let i = size - 7; i < size; i++) {
    isFunc[i][8] = true;
  }
}

function placeDataBits(modules, isFunc, codewords) {
  const size = modules.length;
  const totalBits = codewords.length * 8;
  let bitIndex = 0;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? (size - 1 - step) : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = right - offset;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIndex < totalBits) {
            const byteIdx = bitIndex >>> 3;
            const bitInByte = 7 - (bitIndex & 7);
            dark = ((codewords[byteIdx] >>> bitInByte) & 1) !== 0;
            bitIndex++;
          }
          modules[r][c] = dark;
        }
      }
    }
    upward = !upward;
  }
}

function shouldInvert(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function applyMaskCopy(base, isFunc, mask) {
  const size = base.length;
  const out = createMatrix(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let val = base[r][c];
      if (!isFunc[r][c] && shouldInvert(mask, r, c)) {
        val = !val;
      }
      out[r][c] = val;
    }
  }
  return out;
}

function computeFormatBitsEcM(mask) {
  const data = (0b00 << 3) | (mask & 0b111);
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if (((rem >>> (i + 10)) & 1) !== 0) {
      rem ^= 0x537 << i;
    }
  }
  const raw = (data << 10) | rem;
  return raw ^ 0x5412;
}

function drawFormatBits(matrix, mask) {
  const size = matrix.length;
  const fmt = computeFormatBitsEcM(mask);

  for (let i = 0; i <= 5; i++) {
    matrix[8][i] = ((fmt >>> (14 - i)) & 1) !== 0;
  }
  matrix[8][7] = ((fmt >>> 8) & 1) !== 0;
  matrix[8][8] = ((fmt >>> 7) & 1) !== 0;
  matrix[7][8] = ((fmt >>> 6) & 1) !== 0;
  for (let i = 0; i <= 5; i++) {
    matrix[5 - i][8] = ((fmt >>> (5 - i)) & 1) !== 0;
  }

  for (let i = 0; i < 7; i++) {
    matrix[size - 1 - i][8] = ((fmt >>> (14 - i)) & 1) !== 0;
  }
  for (let i = 0; i < 8; i++) {
    matrix[8][size - 8 + i] = ((fmt >>> (7 - i)) & 1) !== 0;
  }
}

function matchesFinderLikeRow(m, r, c) {
  const p1 = m[r][c] && !m[r][c + 1] && m[r][c + 2] && m[r][c + 3] && m[r][c + 4]
    && !m[r][c + 5] && m[r][c + 6] && !m[r][c + 7] && !m[r][c + 8] && !m[r][c + 9] && !m[r][c + 10];
  const p2 = !m[r][c] && !m[r][c + 1] && !m[r][c + 2] && !m[r][c + 3] && m[r][c + 4]
    && !m[r][c + 5] && m[r][c + 6] && m[r][c + 7] && m[r][c + 8] && !m[r][c + 9] && m[r][c + 10];
  return p1 || p2;
}

function matchesFinderLikeCol(m, r, c) {
  const p1 = m[r][c] && !m[r + 1][c] && m[r + 2][c] && m[r + 3][c] && m[r + 4][c]
    && !m[r + 5][c] && m[r + 6][c] && !m[r + 7][c] && !m[r + 8][c] && !m[r + 9][c] && !m[r + 10][c];
  const p2 = !m[r][c] && !m[r + 1][c] && !m[r + 2][c] && !m[r + 3][c] && m[r + 4][c]
    && !m[r + 5][c] && m[r + 6][c] && m[r + 7][c] && m[r + 8][c] && !m[r + 9][c] && m[r + 10][c];
  return p1 || p2;
}

function evaluatePenalty(m) {
  const size = m.length;
  let penalty = 0;

  for (let r = 0; r < size; r++) {
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (m[r][c] === m[r][c - 1]) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c++) {
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (m[r][c] === m[r - 1][c]) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r][c];
      if (m[r][c + 1] === v && m[r + 1][c] === v && m[r + 1][c + 1] === v) {
        penalty += 3;
      }
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      if (matchesFinderLikeRow(m, r, c)) penalty += 40;
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 11; r++) {
      if (matchesFinderLikeCol(m, r, c)) penalty += 40;
    }
  }

  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (m[r][c]) darkCount++;
    }
  }
  const total = size * size;
  const k = Math.floor(Math.abs((darkCount * 100) / total - 50) / 5);
  penalty += k * 10;
  return penalty;
}

function encode(text) {
  const payload = Buffer.from(String(text || ''), 'utf8');
  const spec = selectVersion(payload.length);
  const dataCodewords = encodeDataCodewords(payload, spec);
  const finalCodewords = interleaveWithEc(dataCodewords, spec);

  const size = spec.size;
  const baseModules = createMatrix(size);
  const isFunction = createMatrix(size);

  drawFunctionPatterns(baseModules, isFunction, spec);
  placeDataBits(baseModules, isFunction, finalCodewords);

  let bestPenalty = Number.MAX_SAFE_INTEGER;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = applyMaskCopy(baseModules, isFunction, mask);
    drawFormatBits(candidate, mask);
    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = candidate;
    }
  }
  return bestMatrix;
}

function toSvg(text) {
  const matrix = encode(text);
  const size = matrix.length;
  const quiet = 4;
  const fullSize = size + quiet * 2;
  const parts = [];

  for (let r = 0; r < size; r++) {
    let c = 0;
    while (c < size) {
      if (matrix[r][c]) {
        const start = c;
        while (c < size && matrix[r][c]) c++;
        const run = c - start;
        parts.push(`M${start + quiet} ${r + quiet}h${run}v1h-${run}z`);
      } else {
        c++;
      }
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fullSize} ${fullSize}" shape-rendering="crispEdges" role="img" aria-label="QR Code">`,
    `  <rect width="${fullSize}" height="${fullSize}" fill="#ffffff"/>`,
    `  <path fill="#0f172a" d="${parts.join('')}"/>`,
    '</svg>\n'
  ].join('\n');
}

module.exports = {
  encode,
  toSvg,
  gfMul,
  buildGeneratorPoly,
  computeReedSolomon
};
