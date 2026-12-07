'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const network = require('./network');
const qrcode = require('./qrcode');
const geoip = require('./geoip');

const DEFAULT_PORT = 8899;
const MAX_PORT_TRY = 8910;
const MAX_TEXT_ITEMS = 50;

const RESERVED_WIN_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL',
  'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9',
  'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'
]);

const MIME_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  flac: 'audio/flac',
  pdf: 'application/pdf',
  txt: 'text/plain; charset=UTF-8',
  md: 'text/plain; charset=UTF-8',
  csv: 'text/csv; charset=UTF-8',
  json: 'application/json; charset=UTF-8',
  xml: 'application/xml; charset=UTF-8',
  html: 'text/html; charset=UTF-8',
  htm: 'text/html; charset=UTF-8',
  css: 'text/css; charset=UTF-8',
  js: 'application/javascript; charset=UTF-8',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
};

function guessMimeType(fileName) {
  if (!fileName) return 'application/octet-stream';
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return 'application/octet-stream';
  const ext = fileName.slice(dot + 1).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function sanitizeFileName(raw) {
  if (!raw || typeof raw !== 'string') return 'unnamed_file';
  let name = raw.trim();
  const slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
  if (slash >= 0) {
    name = name.slice(slash + 1);
  }

  let cleaned = '';
  for (let i = 0; i < name.length; i++) {
    const code = name.charCodeAt(i);
    const ch = name[i];
    if (code < 0x20 || '<>:"/\\|?*'.includes(ch)) {
      cleaned += '_';
    } else {
      cleaned += ch;
    }
  }
  name = cleaned.trim();
  while (name.length > 0 && (name.endsWith('.') || name.endsWith(' '))) {
    name = name.slice(0, -1);
  }
  if (!name || name === '.' || name === '..') {
    return 'unnamed_file';
  }
  const dot = name.indexOf('.');
  const stem = (dot > 0 ? name.slice(0, dot) : name).toUpperCase();
  if (RESERVED_WIN_NAMES.has(stem)) {
    name = '_' + name;
  }
  return name;
}

function allocateUniqueFile(dir, rawName) {
  fs.mkdirSync(dir, { recursive: true });
  const safeName = sanitizeFileName(rawName);
  const dotIdx = safeName.lastIndexOf('.');
  const base = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const ext = dotIdx > 0 ? safeName.slice(dotIdx) : '';

  let candidate = path.join(dir, safeName);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${counter})${ext}`);
    counter++;
  }
  return candidate;
}

function buildContentDisposition(type, filename) {
  let fallback = '';
  for (let i = 0; i < filename.length; i++) {
    const code = filename.charCodeAt(i);
    const ch = filename[i];
    if (code >= 0x20 && code <= 0x7e && ch !== '"' && ch !== '\\') {
      fallback += ch;
    } else {
      fallback += '_';
    }
  }
  if (!fallback) fallback = 'file';
  const encoded = encodeURIComponent(filename);
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function detectDeviceLabel(ua) {
  if (!ua) return '未知设备';
  if (ua.includes('iPhone')) return 'iPhone';
  if (ua.includes('iPad')) return 'iPad';
  if (ua.includes('Android')) return 'Android 手机';
  if (ua.includes('Macintosh') || ua.includes('Mac OS X')) return 'Mac';
  if (ua.includes('Windows')) return 'Windows 电脑';
  if (ua.includes('Linux')) return 'Linux 设备';
  return '浏览器设备';
}

function detectAcceptLanguage(header) {
  if (!header || !String(header).trim()) return '';
  return String(header).toLowerCase().includes('zh') ? 'zh' : 'en';
}

function createLanDropServer(options) {
  const opts = options || {};
  const baseDir = path.resolve(opts.baseDir || process.cwd());
  const webDir = path.resolve(opts.webDir || path.join(baseDir, 'web'));
  const defaultSaveDir = path.resolve(opts.defaultSaveDir || path.join(baseDir, 'received_files'));
  const configFile = path.join(baseDir, 'config.json');
  const stateFile = path.join(baseDir, '.landrop-state.json');
  const nativeHandlers = opts.nativeHandlers || {};

  let configuredPort = Number.isInteger(opts.port) ? opts.port : DEFAULT_PORT;
  let actualPort = configuredPort;
  let saveDir = defaultSaveDir;
  let autoDownloadOnPc = false;
  let soundEnabled = true;

  let files = [];
  let texts = [];
  const activeUploads = new Map();
  const sseClients = new Set();
  let stateWriteChain = Promise.resolve();
  let uploadFinishChain = Promise.resolve();
  let httpServer = null;
  let heartbeatTimer = null;

  function loadConfig(cliSaveDir) {
    saveDir = defaultSaveDir;
    if (fs.existsSync(configFile)) {
      try {
        const cfg = JSON.parse(fs.readFileSync(configFile, 'utf8'));
        if (typeof cfg.saveDir === 'string' && cfg.saveDir.trim()) {
          const p = cfg.saveDir.trim();
          saveDir = path.isAbsolute(p) ? path.resolve(p) : path.resolve(baseDir, p);
        }
        if (typeof cfg.autoDownloadOnPc === 'boolean') {
          autoDownloadOnPc = cfg.autoDownloadOnPc;
        }
        if (typeof cfg.soundEnabled === 'boolean') {
          soundEnabled = cfg.soundEnabled;
        }
        if (typeof cfg.port === 'number' && opts.port === undefined && cfg.port > 0 && cfg.port <= 65535) {
          configuredPort = cfg.port;
        }
      } catch (_) {
      }
    }
    if (cliSaveDir) {
      saveDir = path.isAbsolute(cliSaveDir) ? path.resolve(cliSaveDir) : path.resolve(baseDir, cliSaveDir);
    }
    fs.mkdirSync(baseDir, { recursive: true });
    fs.mkdirSync(saveDir, { recursive: true });
    saveConfig();
  }

  function saveConfig() {
    try {
      fs.writeFileSync(configFile, JSON.stringify({
        saveDir: saveDir,
        port: configuredPort,
        autoDownloadOnPc: autoDownloadOnPc,
        soundEnabled: soundEnabled
      }, null, 2), 'utf8');
    } catch (_) {
    }
  }

  function loadState() {
    files = [];
    texts = [];
    if (!fs.existsSync(stateFile)) return;
    try {
      const root = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (Array.isArray(root.files)) {
        for (const item of root.files) {
          if (item && typeof item.id === 'string' && typeof item.storedName === 'string') {
            files.push({
              id: item.id,
              originalName: typeof item.originalName === 'string' ? item.originalName : item.storedName,
              storedName: item.storedName,
              size: typeof item.size === 'number' ? item.size : 0,
              mimeType: typeof item.mimeType === 'string' ? item.mimeType : guessMimeType(item.storedName),
              device: typeof item.device === 'string' ? item.device : '未知设备',
              senderIp: typeof item.senderIp === 'string' ? item.senderIp : '',
              uploadedAt: typeof item.uploadedAt === 'number' ? item.uploadedAt : Date.now(),
              isNew: Boolean(item.isNew),
              source: typeof item.source === 'string' ? item.source : 'upload'
            });
          }
        }
      }
      if (Array.isArray(root.texts)) {
        for (const item of root.texts) {
          if (item && typeof item.id === 'string' && typeof item.text === 'string') {
            texts.push({
              id: item.id,
              text: item.text,
              device: typeof item.device === 'string' ? item.device : '未知设备',
              senderIp: typeof item.senderIp === 'string' ? item.senderIp : '',
              createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now()
            });
          }
        }
      }
    } catch (_) {
    }
  }

  function saveState() {
    const payload = JSON.stringify({ files, texts }, null, 2);
    stateWriteChain = stateWriteChain.then(() => {
      try {
        fs.writeFileSync(stateFile, payload, 'utf8');
      } catch (_) {
      }
    });
  }

  function reconcileSaveDir() {
    try {
      fs.mkdirSync(saveDir, { recursive: true });
    } catch (_) {
      return;
    }

    const diskFiles = new Map();
    let entries;
    try {
      entries = fs.readdirSync(saveDir, { withFileTypes: true });
    } catch (_) {
      return;
    }

    for (const ent of entries) {
      if (!ent.isFile()) continue;
      const name = ent.name;
      if (name.startsWith('.landrop-') || name.endsWith('.part')) continue;
      const fullPath = path.join(saveDir, name);
      try {
        const st = fs.statSync(fullPath);
        diskFiles.set(name, st);
      } catch (_) {
      }
    }

    let changed = false;
    const known = new Set();
    files = files.filter((entry) => {
      const st = diskFiles.get(entry.storedName);
      if (!st) {
        changed = true;
        return false;
      }
      if (st.size !== entry.size) {
        entry.size = st.size;
        changed = true;
      }
      known.add(entry.storedName);
      return true;
    });

    for (const [storedName, st] of diskFiles.entries()) {
      if (!known.has(storedName)) {
        files.push({
          id: crypto.randomUUID(),
          originalName: storedName,
          storedName: storedName,
          size: st.size,
          mimeType: guessMimeType(storedName),
          device: '电脑本地目录',
          senderIp: '127.0.0.1',
          uploadedAt: Math.round(st.mtimeMs || Date.now()),
          isNew: false,
          source: 'pc_folder'
        });
        changed = true;
      }
    }

    files.sort((a, b) => b.uploadedAt - a.uploadedAt);
    if (changed) saveState();
  }

  function sendJson(res, status, data) {
    const body = Buffer.from(JSON.stringify(data), 'utf8');
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=UTF-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-cache'
    });
    res.end(body);
  }

  function sendError(res, status, message) {
    sendJson(res, status, { error: message || 'Error' });
  }

  function broadcastEvent(eventName, dataObj) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(dataObj)}\n\n`;
    let removed = false;
    for (const res of Array.from(sseClients)) {
      try {
        if (res.writableEnded || res.destroyed) {
          sseClients.delete(res);
          removed = true;
        } else {
          res.write(frame);
        }
      } catch (_) {
        sseClients.delete(res);
        removed = true;
      }
    }
    if (removed) {
      const countFrame = `event: clients_changed\ndata: ${JSON.stringify({ onlineClients: sseClients.size })}\n\n`;
      for (const res of Array.from(sseClients)) {
        try {
          if (!res.writableEnded && !res.destroyed) res.write(countFrame);
        } catch (_) {
        }
      }
    }
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let total = 0;
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > 2 * 1024 * 1024) {
          reject(new Error('Request body too large'));
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw.trim()) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(raw));
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }

  function serveStatic(res, fileName, contentType) {
    const filePath = path.resolve(webDir, fileName);
    if (!filePath.startsWith(webDir + path.sep) && filePath !== webDir) {
      sendError(res, 404, 'Missing asset');
      return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        sendError(res, 404, 'Missing asset: ' + fileName);
        return;
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': data.length,
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });
      res.end(data);
    });
  }

  async function handleInfo(req, res) {
    const ifaces = network.listLanInterfaces();
    const recommendedIp = ifaces.length === 0 ? '127.0.0.1' : ifaces[0].ip;
    const recommendedUrl = `http://${recommendedIp}:${actualPort}`;
    const ua = req.headers['user-agent'] || '';
    const remoteIp = req.socket ? req.socket.remoteAddress : '';
    const geo = await geoip.getGeo(false, 1200);

    sendJson(res, 200, {
      hostname: network.getHostname(),
      port: actualPort,
      recommendedIp: recommendedIp,
      recommendedUrl: recommendedUrl,
      interfaces: ifaces,
      saveDir: saveDir,
      isLocalPc: network.isLocalClient(remoteIp),
      onlineClients: sseClients.size,
      autoDownloadOnPc: autoDownloadOnPc,
      soundEnabled: soundEnabled,
      detectedDevice: detectDeviceLabel(ua),
      isWeChat: ua.includes('MicroMessenger'),
      geo: geo,
      acceptLanguage: detectAcceptLanguage(req.headers['accept-language'])
    });
  }

  async function handleGeo(reqUrl, res) {
    const q = reqUrl.searchParams;
    const refresh = q.get('refresh') === '1' || String(q.get('refresh') || '').toLowerCase() === 'true';
    const geo = await geoip.getGeo(refresh, refresh ? 5000 : 1200);
    if (refresh && geo.detected) {
      broadcastEvent('geo_updated', geo);
    }
    sendJson(res, 200, geo);
  }

  function handleQrCode(reqUrl, res) {
    let text = reqUrl.searchParams.get('text');
    if (!text || !text.trim()) {
      const ifaces = network.listLanInterfaces();
      const ip = ifaces.length === 0 ? '127.0.0.1' : ifaces[0].ip;
      text = `http://${ip}:${actualPort}`;
    }
    try {
      const svg = Buffer.from(qrcode.toSvg(text), 'utf8');
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=UTF-8',
        'Content-Length': svg.length,
        'Cache-Control': 'no-cache'
      });
      res.end(svg);
    } catch (err) {
      sendError(res, 400, err.message);
    }
  }

  function handleSse(req, res) {
    if (req.socket) {
      req.socket.setNoDelay(true);
      req.socket.setTimeout(0);
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=UTF-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    sseClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ onlineClients: sseClients.size })}\n\n`);
    broadcastEvent('clients_changed', { onlineClients: sseClients.size });

    req.on('close', () => {
      if (sseClients.delete(res)) {
        broadcastEvent('clients_changed', { onlineClients: sseClients.size });
      }
    });
  }

  function handleUpload(req, reqUrl, res) {
    const q = reqUrl.searchParams;
    let rawName = q.get('name');
    if (!rawName || !rawName.trim()) {
      const hdr = req.headers['x-file-name'];
      if (hdr) {
        try {
          rawName = decodeURIComponent(String(hdr));
        } catch (_) {
          rawName = String(hdr);
        }
      }
    }
    const safeName = sanitizeFileName(rawName);
    const device = (q.get('device') && q.get('device').trim())
      ? q.get('device').trim()
      : detectDeviceLabel(req.headers['user-agent'] || '');
    const uploadId = (q.get('id') && q.get('id').trim()) ? q.get('id').trim() : crypto.randomUUID();

    const clHeader = req.headers['content-length'];
    const contentLength = clHeader !== undefined && String(clHeader).trim() !== ''
      ? Number(clHeader)
      : -1;

    const currentSaveDir = saveDir;
    fs.mkdirSync(currentSaveDir, { recursive: true });
    const tempFile = path.join(currentSaveDir, `.landrop-upload-${crypto.randomUUID()}.part`);

    const startedAt = Date.now();
    const progress = {
      id: uploadId,
      name: safeName,
      device: device,
      bytesReceived: 0,
      totalBytes: Number.isFinite(contentLength) ? contentLength : -1,
      speedBps: 0,
      percent: 0
    };
    activeUploads.set(uploadId, progress);
    broadcastEvent('upload_progress', progress);

    const writeStream = fs.createWriteStream(tempFile);
    let received = 0;
    let lastBroadcast = Date.now();
    let failed = false;

    function cleanupFailure(statusCode, msg) {
      if (failed) return;
      failed = true;
      activeUploads.delete(uploadId);
      try {
        writeStream.destroy();
      } catch (_) {
      }
      fs.unlink(tempFile, () => {});
      broadcastEvent('upload_cancelled', { id: uploadId, name: safeName, device: device });
      if (!res.headersSent) {
        sendError(res, statusCode, msg);
      }
    }

    req.on('data', (chunk) => {
      if (failed) return;
      received += chunk.length;
      const ok = writeStream.write(chunk);
      if (!ok) {
        req.pause();
        writeStream.once('drain', () => {
          if (!failed) req.resume();
        });
      }
      const now = Date.now();
      if (now - lastBroadcast >= 250) {
        const elapsedMs = Math.max(1, now - startedAt);
        progress.bytesReceived = received;
        progress.speedBps = Math.floor((received * 1000) / elapsedMs);
        progress.percent = progress.totalBytes > 0
          ? Math.min(100, Math.floor((received * 100) / progress.totalBytes))
          : 0;
        broadcastEvent('upload_progress', progress);
        lastBroadcast = now;
      }
    });

    req.on('aborted', () => {
      cleanupFailure(400, '上传中断');
    });

    req.on('error', (err) => {
      cleanupFailure(400, '上传中断: ' + err.message);
    });

    writeStream.on('error', (err) => {
      cleanupFailure(500, '写入磁盘失败: ' + err.message);
    });

    req.on('end', () => {
      if (failed) return;
      if (Number.isFinite(contentLength) && contentLength >= 0 && received !== contentLength) {
        cleanupFailure(400, `Incomplete upload: expected ${contentLength} bytes, got ${received}`);
        return;
      }
      writeStream.end(() => {
        if (failed) return;
        activeUploads.delete(uploadId);

        uploadFinishChain = uploadFinishChain.then(() => {
          const target = allocateUniqueFile(currentSaveDir, safeName);
          try {
            fs.renameSync(tempFile, target);
          } catch (_) {
            fs.copyFileSync(tempFile, target);
            fs.unlinkSync(tempFile);
          }
          const storedName = path.basename(target);
          const entry = {
            id: crypto.randomUUID(),
            originalName: safeName,
            storedName: storedName,
            size: received,
            mimeType: guessMimeType(storedName),
            device: device,
            senderIp: network.normalizeIp(req.socket ? req.socket.remoteAddress : ''),
            uploadedAt: Date.now(),
            isNew: true,
            source: 'upload'
          };
          files.unshift(entry);
          saveState();

          broadcastEvent('file_added', { ...entry, uploadId: uploadId });
          if (typeof nativeHandlers.onFileAdded === 'function') {
            try {
              nativeHandlers.onFileAdded(entry, target);
            } catch (_) {
            }
          }
          sendJson(res, 200, entry);
        }).catch((err) => {
          fs.unlink(tempFile, () => {});
          if (!res.headersSent) {
            sendError(res, 500, err.message);
          }
        });
      });
    });
  }

  function handleListFiles(res) {
    reconcileSaveDir();
    sendJson(res, 200, {
      files: files,
      texts: texts,
      activeUploads: Array.from(activeUploads.values())
    });
  }

  function handleFileContent(req, reqUrl, res, id, headOnly) {
    const targetEntry = files.find((f) => f.id === id);
    if (!targetEntry) {
      sendError(res, 404, 'File not found');
      return;
    }
    const filePath = path.resolve(saveDir, targetEntry.storedName);
    if ((!filePath.startsWith(saveDir + path.sep) && filePath !== saveDir) || !fs.existsSync(filePath)) {
      sendError(res, 404, 'File missing on disk');
      return;
    }

    const st = fs.statSync(filePath);
    const fileSize = st.size;
    const dlParam = reqUrl.searchParams.get('download');
    const forceDownload = dlParam === '1' || String(dlParam || '').toLowerCase() === 'true';
    const mime = targetEntry.mimeType || guessMimeType(targetEntry.storedName);
    const disposition = buildContentDisposition(forceDownload ? 'attachment' : 'inline', targetEntry.originalName);

    const headers = {
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
      'Content-Disposition': disposition
    };

    const rangeHeader = req.headers.range;
    let start = 0;
    let end = fileSize - 1;
    let isPartial = false;

    if (rangeHeader && String(rangeHeader).trim().toLowerCase().startsWith('bytes=')) {
      if (fileSize === 0) {
        res.writeHead(416, { ...headers, 'Content-Range': 'bytes */0' });
        res.end();
        return;
      }
      let spec = String(rangeHeader).trim().slice(6).trim();
      const comma = spec.indexOf(',');
      if (comma >= 0) spec = spec.slice(0, comma).trim();
      const dash = spec.indexOf('-');
      if (dash < 0) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return;
      }
      const startStr = spec.slice(0, dash).trim();
      const endStr = spec.slice(dash + 1).trim();
      if (!startStr) {
        const suffix = Number.parseInt(endStr, 10);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.writeHead(416, { ...headers, 'Content-Range': `bytes */${fileSize}` });
          res.end();
          return;
        }
        start = Math.max(0, fileSize - suffix);
        end = fileSize - 1;
      } else {
        start = Number.parseInt(startStr, 10);
        end = endStr ? Math.min(Number.parseInt(endStr, 10), fileSize - 1) : (fileSize - 1);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= fileSize) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return;
      }
      isPartial = true;
    }

    const contentLength = fileSize === 0 ? 0 : (end - start + 1);
    headers['Content-Length'] = contentLength;
    if (isPartial) {
      headers['Content-Range'] = `bytes ${start}-${end}/${fileSize}`;
    }

    res.writeHead(isPartial ? 206 : 200, headers);
    if (headOnly || contentLength === 0) {
      res.end();
      return;
    }

    const stream = fs.createReadStream(filePath, { start: start, end: end });
    stream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    res.on('close', () => {
      stream.destroy();
    });
    stream.pipe(res);
  }

  async function handleMarkRead(req, res) {
    let targetId = null;
    try {
      const body = await readJsonBody(req);
      if (typeof body.id === 'string' && body.id.trim()) {
        targetId = body.id.trim();
      }
    } catch (_) {
    }

    const updatedIds = [];
    let changed = false;
    for (const f of files) {
      if (f.isNew && (!targetId || f.id === targetId)) {
        f.isNew = false;
        updatedIds.push(f.id);
        changed = true;
      }
    }
    if (changed) saveState();

    const payload = { ids: updatedIds, all: targetId === null };
    broadcastEvent('files_read', payload);
    sendJson(res, 200, payload);
  }

  function handleDeleteFile(res, id) {
    const idx = files.findIndex((f) => f.id === id);
    if (idx < 0) {
      sendError(res, 404, 'File not found');
      return;
    }
    const [removed] = files.splice(idx, 1);
    const p = path.resolve(saveDir, removed.storedName);
    if (p.startsWith(saveDir + path.sep) && fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch (_) {
      }
    }
    saveState();
    const payload = { id: id };
    broadcastEvent('file_deleted', payload);
    sendJson(res, 200, payload);
  }

  async function handleAddText(req, res) {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (_) {
      sendError(res, 400, 'Invalid JSON');
      return;
    }
    if (typeof body.text !== 'string' || !body.text.trim()) {
      sendError(res, 400, '文本内容不能为空');
      return;
    }
    const device = (typeof body.device === 'string' && body.device.trim())
      ? body.device.trim()
      : detectDeviceLabel(req.headers['user-agent'] || '');

    const entry = {
      id: crypto.randomUUID(),
      text: body.text.trim(),
      device: device,
      senderIp: network.normalizeIp(req.socket ? req.socket.remoteAddress : ''),
      createdAt: Date.now()
    };
    texts.unshift(entry);
    while (texts.length > MAX_TEXT_ITEMS) {
      texts.pop();
    }
    saveState();
    broadcastEvent('text_added', entry);
    sendJson(res, 200, entry);
  }

  function handleDeleteText(res, id) {
    const idx = texts.findIndex((t) => t.id === id);
    if (idx < 0) {
      sendError(res, 404, 'Text item not found');
      return;
    }
    texts.splice(idx, 1);
    saveState();
    const payload = { id: id };
    broadcastEvent('text_deleted', payload);
    sendJson(res, 200, payload);
  }

  function requireLocalPc(req, res) {
    const remoteIp = req.socket ? req.socket.remoteAddress : '';
    if (!network.isLocalClient(remoteIp)) {
      sendError(res, 403, '仅限电脑本机端调用此接口');
      return false;
    }
    return true;
  }

  async function handleOpenFolder(req, res) {
    if (!requireLocalPc(req, res)) return;
    fs.mkdirSync(saveDir, { recursive: true });
    if (typeof nativeHandlers.openFolder === 'function') {
      await nativeHandlers.openFolder(saveDir);
    } else if (process.platform === 'win32') {
      spawn('explorer.exe', [saveDir], { detached: true, stdio: 'ignore' }).unref();
    }
    sendJson(res, 200, { ok: true, path: saveDir });
  }

  async function handleRevealFile(req, reqUrl, res) {
    if (!requireLocalPc(req, res)) return;
    let id = reqUrl.searchParams.get('id');
    if (!id) {
      try {
        const body = await readJsonBody(req);
        if (typeof body.id === 'string') id = body.id;
      } catch (_) {
      }
    }
    const entry = files.find((f) => f.id === id);
    if (!entry) {
      sendError(res, 404, 'File not found');
      return;
    }
    const filePath = path.resolve(saveDir, entry.storedName);
    if (!fs.existsSync(filePath)) {
      sendError(res, 404, 'File missing on disk');
      return;
    }
    if (typeof nativeHandlers.revealFile === 'function') {
      await nativeHandlers.revealFile(filePath);
    } else if (process.platform === 'win32') {
      spawn('explorer.exe', [`/select,"${filePath}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
    }
    sendJson(res, 200, { ok: true, path: filePath });
  }

  async function handlePickFolder(req, res) {
    if (!requireLocalPc(req, res)) return;
    if (typeof nativeHandlers.pickFolder === 'function') {
      const selected = await nativeHandlers.pickFolder(saveDir);
      if (!selected) {
        sendJson(res, 200, { cancelled: true, path: '' });
      } else {
        sendJson(res, 200, { cancelled: false, path: path.resolve(selected) });
      }
      return;
    }
    sendJson(res, 200, { cancelled: true, path: '' });
  }

  async function handleUpdateSettings(req, res) {
    if (!requireLocalPc(req, res)) return;
    let body;
    try {
      body = await readJsonBody(req);
    } catch (_) {
      sendError(res, 400, 'Invalid JSON');
      return;
    }

    let dirChanged = false;
    if (typeof body.saveDir === 'string') {
      const rawDir = body.saveDir.trim();
      if (!rawDir) {
        sendError(res, 400, '保存目录不能为空');
        return;
      }
      const nextDir = path.isAbsolute(rawDir) ? path.resolve(rawDir) : path.resolve(baseDir, rawDir);
      try {
        fs.mkdirSync(nextDir, { recursive: true });
        if (!fs.statSync(nextDir).isDirectory()) {
          sendError(res, 400, '目标路径不是有效文件夹');
          return;
        }
      } catch (err) {
        sendError(res, 400, '无法创建或访问目录: ' + err.message);
        return;
      }
      if (nextDir !== saveDir) {
        saveDir = nextDir;
        dirChanged = true;
      }
    }

    if (typeof body.autoDownloadOnPc === 'boolean') {
      autoDownloadOnPc = body.autoDownloadOnPc;
    }
    if (typeof body.soundEnabled === 'boolean') {
      soundEnabled = body.soundEnabled;
    }

    saveConfig();
    if (dirChanged) {
      reconcileSaveDir();
    }

    const resp = {
      saveDir: saveDir,
      autoDownloadOnPc: autoDownloadOnPc,
      soundEnabled: soundEnabled,
      dirChanged: dirChanged
    };
    broadcastEvent('config_changed', resp);
    sendJson(res, 200, resp);
  }

  async function routeRequest(req, res) {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = reqUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        serveStatic(res, 'index.html', 'text/html; charset=UTF-8');
      } else if (method === 'GET' && pathname === '/style.css') {
        serveStatic(res, 'style.css', 'text/css; charset=UTF-8');
      } else if (method === 'GET' && pathname === '/app.js') {
        serveStatic(res, 'app.js', 'application/javascript; charset=UTF-8');
      } else if (method === 'GET' && pathname === '/api/info') {
        await handleInfo(req, res);
      } else if (method === 'GET' && pathname === '/api/geo') {
        await handleGeo(reqUrl, res);
      } else if (method === 'GET' && pathname === '/api/qrcode') {
        handleQrCode(reqUrl, res);
      } else if (method === 'GET' && pathname === '/api/events') {
        handleSse(req, res);
      } else if (method === 'POST' && pathname === '/api/upload') {
        handleUpload(req, reqUrl, res);
      } else if (method === 'GET' && pathname === '/api/files') {
        handleListFiles(res);
      } else if (method === 'POST' && pathname === '/api/files/mark-read') {
        await handleMarkRead(req, res);
      } else if ((method === 'GET' || method === 'HEAD')
        && pathname.startsWith('/api/files/') && pathname.endsWith('/content')) {
        const id = decodeURIComponent(pathname.slice('/api/files/'.length, -'/content'.length));
        handleFileContent(req, reqUrl, res, id, method === 'HEAD');
      } else if (method === 'DELETE' && pathname.startsWith('/api/files/')) {
        const id = decodeURIComponent(pathname.slice('/api/files/'.length));
        handleDeleteFile(res, id);
      } else if (method === 'POST' && pathname === '/api/texts') {
        await handleAddText(req, res);
      } else if (method === 'DELETE' && pathname.startsWith('/api/texts/')) {
        const id = decodeURIComponent(pathname.slice('/api/texts/'.length));
        handleDeleteText(res, id);
      } else if (method === 'POST' && pathname === '/api/open-folder') {
        await handleOpenFolder(req, res);
      } else if (method === 'POST' && pathname === '/api/reveal-file') {
        await handleRevealFile(req, reqUrl, res);
      } else if (method === 'POST' && pathname === '/api/pick-folder') {
        await handlePickFolder(req, res);
      } else if (method === 'POST' && pathname === '/api/settings') {
        await handleUpdateSettings(req, res);
      } else {
        sendError(res, 404, 'Not found: ' + pathname);
      }
    } catch (err) {
      if (!res.headersSent) {
        sendError(res, 500, 'Internal error: ' + err.message);
      }
    }
  }

  function tryListen(port) {
    return new Promise((resolve, reject) => {
      const srv = http.createServer(routeRequest);
      srv.requestTimeout = 0;
      srv.headersTimeout = 60000;
      const onError = (err) => {
        srv.close();
        reject(err);
      };
      srv.once('error', onError);
      srv.listen(port, '0.0.0.0', () => {
        srv.removeListener('error', onError);
        resolve(srv);
      });
    });
  }

  async function start() {
    loadConfig(opts.initialSaveDir);
    loadState();
    reconcileSaveDir();

    if (opts.strictPort) {
      httpServer = await tryListen(configuredPort);
    } else {
      const startPort = configuredPort > 0 ? configuredPort : DEFAULT_PORT;
      const endPort = Math.max(startPort, MAX_PORT_TRY);
      let lastErr = null;
      for (let p = startPort; p <= endPort; p++) {
        try {
          httpServer = await tryListen(p);
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!httpServer) {
        throw lastErr || new Error('No available port');
      }
    }

    actualPort = httpServer.address().port;

    geoip.warmUpAsync((geo) => {
      if (geo && geo.detected) {
        broadcastEvent('geo_updated', geo);
      }
    });

    heartbeatTimer = setInterval(() => {
      for (const res of Array.from(sseClients)) {
        try {
          if (res.writableEnded || res.destroyed) {
            sseClients.delete(res);
          } else {
            res.write(': ping\n\n');
          }
        } catch (_) {
          sseClients.delete(res);
        }
      }
    }, 15000);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }

    return {
      port: actualPort,
      saveDir: saveDir
    };
  }

  function stop() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    for (const res of Array.from(sseClients)) {
      try {
        res.end();
      } catch (_) {
      }
    }
    sseClients.clear();
    if (httpServer) {
      try {
        httpServer.close();
      } catch (_) {
      }
      httpServer = null;
    }
  }

  return {
    start,
    stop,
    getActualPort: () => actualPort,
    getSaveDir: () => saveDir,
    getRecommendedUrl: () => {
      const ifaces = network.listLanInterfaces();
      const ip = ifaces.length === 0 ? '127.0.0.1' : ifaces[0].ip;
      return `http://${ip}:${actualPort}`;
    }
  };
}

module.exports = {
  createLanDropServer,
  sanitizeFileName,
  allocateUniqueFile,
  guessMimeType
};
