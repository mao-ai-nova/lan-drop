'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const network = require('./network');
const qrcode = require('./qrcode');
const geoip = require('./geoip');
const { createLanDropServer, sanitizeFileName, allocateUniqueFile } = require('./server');

function verifyFinder(m, top, left) {
  for (let dr = 0; dr < 7; dr++) {
    for (let dc = 0; dc < 7; dc++) {
      const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      assert.strictEqual(m[top + dr][left + dc], dist !== 2, `Finder (${top},${left})`);
    }
  }
}

function verifyQrMatrix(text, expectedVersion) {
  const m = qrcode.encode(text);
  const size = 17 + 4 * expectedVersion;
  assert.strictEqual(m.length, size, `QR size V${expectedVersion}`);

  verifyFinder(m, 0, 0);
  verifyFinder(m, 0, size - 7);
  verifyFinder(m, size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    const expected = i % 2 === 0;
    assert.strictEqual(m[6][i], expected, `Timing row 6 col ${i}`);
    assert.strictEqual(m[i][6], expected, `Timing col 6 row ${i}`);
  }
  assert.strictEqual(m[size - 8][8], true, 'Fixed dark module');

  let fmt1 = 0;
  for (let i = 0; i <= 5; i++) fmt1 = (fmt1 << 1) | (m[8][i] ? 1 : 0);
  fmt1 = (fmt1 << 1) | (m[8][7] ? 1 : 0);
  fmt1 = (fmt1 << 1) | (m[8][8] ? 1 : 0);
  fmt1 = (fmt1 << 1) | (m[7][8] ? 1 : 0);
  for (let i = 5; i >= 0; i--) fmt1 = (fmt1 << 1) | (m[i][8] ? 1 : 0);

  let fmt2 = 0;
  for (let i = 0; i < 7; i++) fmt2 = (fmt2 << 1) | (m[size - 1 - i][8] ? 1 : 0);
  for (let i = 0; i < 8; i++) fmt2 = (fmt2 << 1) | (m[8][size - 8 + i] ? 1 : 0);

  assert.strictEqual(fmt1, fmt2, 'Format copies equal');
  const unmasked = fmt1 ^ 0x5412;
  assert.strictEqual((unmasked >>> 13) & 0b11, 0, 'EC-M == 00');

  let rem = unmasked;
  for (let bit = 14; bit >= 10; bit--) {
    if (((rem >>> bit) & 1) !== 0) rem ^= 0x537 << (bit - 10);
  }
  assert.strictEqual(rem, 0, 'Format BCH(15,5) == 0');
  return m;
}

function testQrCode() {
  const sampleData = Buffer.from([0x40, 0x1a, 0x68, 0x74, 0x74, 0x70, 0xec, 0x11]);
  const ecCount = 16;
  const gen = qrcode.buildGeneratorPoly(ecCount);
  const ec = qrcode.computeReedSolomon(sampleData, gen, ecCount);
  const codeword = Buffer.concat([sampleData, Buffer.from(ec)]);

  let alpha = 1;
  for (let k = 0; k < ecCount; k++) {
    let evalVal = 0;
    for (const b of codeword) {
      evalVal = qrcode.gfMul(evalVal, alpha) ^ b;
    }
    assert.strictEqual(evalVal, 0, `RS syndrome alpha^${k}`);
    alpha = qrcode.gfMul(alpha, 2);
  }

  const lengths = [10, 26, 42, 62, 84, 100];
  lengths.forEach((len, idx) => verifyQrMatrix('a'.repeat(len), idx + 1));

  const lanUrl = 'http://192.168.71.218:8899';
  const m = verifyQrMatrix(lanUrl, 2);
  const svg = qrcode.toSvg(lanUrl);
  assert.ok(svg.includes(`viewBox="0 0 ${m.length + 8} ${m.length + 8}"`), 'SVG quiet zone');
  console.log('[PASS] qrcode.js');
}

function testNetwork() {
  const ifaces = network.listLanInterfaces();
  console.log(`Detected LAN interfaces (${ifaces.length}):`);
  for (const iface of ifaces) {
    console.log(`  - ${iface.ip} | ${iface.displayName} | score=${iface.score} | rec=${iface.recommended}`);
  }
  assert.ok(ifaces.length >= 1, 'At least 1 interface');
  assert.strictEqual(ifaces[0].recommended, true, 'Top interface recommended');
  assert.strictEqual(network.isLocalClient('127.0.0.1'), true);
  assert.strictEqual(network.isLocalClient('::ffff:127.0.0.1'), true);
  assert.strictEqual(network.isLocalClient('::1'), true);
  assert.strictEqual(network.isLocalClient('203.0.113.99'), false);
  console.log('[PASS] network.js');
}

function testGeoIp() {
  assert.strictEqual(geoip.mapCountryCodeToLanguage('CN'), 'zh');
  assert.strictEqual(geoip.mapCountryCodeToLanguage('hk'), 'zh');
  assert.strictEqual(geoip.mapCountryCodeToLanguage('TW'), 'zh');
  assert.strictEqual(geoip.mapCountryCodeToLanguage('US'), 'en');
  assert.strictEqual(geoip.mapCountryCodeToLanguage('JP'), 'en');
  assert.strictEqual(geoip.mapCountryCodeToLanguage(''), '');

  const r1 = geoip.parseProviderResponse('ip-api', '{"status":"success","country":"China","countryCode":"CN","query":"1.2.3.4"}');
  assert.strictEqual(r1.detected, true);
  assert.strictEqual(r1.language, 'zh');

  const r2 = geoip.parseProviderResponse('ipwho', '{"ip":"13.197.44.40","success":true,"country":"Japan","country_code":"JP"}');
  assert.strictEqual(r2.detected, true);
  assert.strictEqual(r2.language, 'en');

  const r3 = geoip.parseProviderResponse('country.is', '{"ip":"8.8.8.8","country":"US"}');
  assert.strictEqual(r3.detected, true);
  assert.strictEqual(r3.language, 'en');
  console.log('[PASS] geoip.js');
}

function testSanitization() {
  assert.strictEqual(sanitizeFileName('../../evil.txt'), 'evil.txt');
  assert.strictEqual(sanitizeFileName('C:\\dir\\a:b*c?.png'), 'a_b_c_.png');
  assert.strictEqual(sanitizeFileName('CON.txt'), '_CON.txt');
  assert.strictEqual(sanitizeFileName('测试照片_你好🎉.jpg'), '测试照片_你好🎉.jpg');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'landrop-node-name-'));
  try {
    const p1 = allocateUniqueFile(tmp, 'photo.jpg');
    assert.strictEqual(path.basename(p1), 'photo.jpg');
    fs.writeFileSync(p1, '1');

    const p2 = allocateUniqueFile(tmp, 'photo.jpg');
    assert.strictEqual(path.basename(p2), 'photo (1).jpg');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log('[PASS] sanitizeFileName & allocateUniqueFile');
}

function httpReq(urlStr, options = {}, bodyBuf = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(urlStr, options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

async function testEndToEnd() {
  const tempBase = fs.mkdtempSync(path.join(os.tmpdir(), 'landrop-node-e2e-'));
  const webDir = path.resolve(__dirname, '..', 'web');
  const saveDir = path.join(tempBase, 'received');

  const server = createLanDropServer({
    baseDir: tempBase,
    webDir: webDir,
    defaultSaveDir: saveDir,
    port: 0,
    strictPort: true
  });

  await server.start();
  const baseUrl = `http://127.0.0.1:${server.getActualPort()}`;

  const sseEvents = [];
  let sseReq = null;
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('SSE connect timeout')), 3000);
    sseReq = http.get(`${baseUrl}/api/events`, (res) => {
      res.setEncoding('utf8');
      let buf = '';
      let currentEvent = '';
      res.on('data', (chunk) => {
        buf += chunk;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();
        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const payload = line.slice(5).trim();
            sseEvents.push({ event: currentEvent, data: payload });
            if (currentEvent === 'connected') {
              clearTimeout(timeout);
              resolve();
            }
          }
        }
      });
    });
    sseReq.on('error', reject);
  });

  async function waitSse(eventName) {
    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      const found = sseEvents.find((e) => e.event === eventName);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 40));
    }
    throw new Error(`Timed out waiting for SSE event: ${eventName}`);
  }

  try {
    const rootRes = await httpReq(`${baseUrl}/`);
    assert.strictEqual(rootRes.status, 200);
    assert.ok(rootRes.body.toString('utf8').includes('lanUrlText'));

    const infoRes = await httpReq(`${baseUrl}/api/info`);
    assert.strictEqual(infoRes.status, 200);
    const info = JSON.parse(infoRes.body.toString('utf8'));
    assert.strictEqual(info.isLocalPc, true);
    assert.ok(info.recommendedUrl.startsWith('http://'));

    const qrRes = await httpReq(`${baseUrl}/api/qrcode?text=${encodeURIComponent('http://192.168.71.218:8899')}`);
    assert.strictEqual(qrRes.status, 200);
    assert.ok(String(qrRes.headers['content-type']).includes('image/svg+xml'));
    assert.ok(qrRes.body.toString('utf8').includes('<svg'));

    const payload = Buffer.alloc(4096);
    for (let i = 0; i < payload.length; i++) payload[i] = i & 0xff;
    const upUrl = `${baseUrl}/api/upload?name=${encodeURIComponent('测试照片_你好.jpg')}&device=${encodeURIComponent('iPhone测试')}&id=up-node-1`;
    const upRes = await httpReq(upUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': payload.length
      }
    }, payload);
    assert.strictEqual(upRes.status, 200);
    const created = JSON.parse(upRes.body.toString('utf8'));
    assert.strictEqual(created.storedName, '测试照片_你好.jpg');
    assert.ok(Buffer.compare(fs.readFileSync(path.join(saveDir, '测试照片_你好.jpg')), payload) === 0);

    const addedEvt = await waitSse('file_added');
    assert.ok(addedEvt.data.includes(created.id));

    const rangeRes = await httpReq(`${baseUrl}/api/files/${created.id}/content`, {
      method: 'GET',
      headers: { Range: 'bytes=0-9' }
    });
    assert.strictEqual(rangeRes.status, 206);
    assert.strictEqual(rangeRes.body.length, 10);

    const textPayload = Buffer.from(JSON.stringify({ text: 'hello node https://example.com', device: 'iPhone' }), 'utf8');
    const txtRes = await httpReq(`${baseUrl}/api/texts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': textPayload.length }
    }, textPayload);
    assert.strictEqual(txtRes.status, 200);
    await waitSse('text_added');

    const delRes = await httpReq(`${baseUrl}/api/files/${created.id}`, { method: 'DELETE' });
    assert.strictEqual(delRes.status, 200);
    await waitSse('file_deleted');
    assert.strictEqual(fs.existsSync(path.join(saveDir, '测试照片_你好.jpg')), false);

    console.log('[PASS] End-to-End Node HTTP + SSE Integration Test');
  } finally {
    if (sseReq) sseReq.destroy();
    server.stop();
    fs.rmSync(tempBase, { recursive: true, force: true });
  }
}

async function main() {
  console.log('Running LAN Drop Electron/Node SelfTest...');
  testQrCode();
  testNetwork();
  testGeoIp();
  testSanitization();
  await testEndToEnd();
  console.log('ALL NODE TESTS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
