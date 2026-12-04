(function () {
  'use strict';

  const state = {
    info: null,
    files: [],
    texts: [],
    remoteUploads: new Map(),
    localQueue: [],
    isUploading: false,
    myUploadIds: new Set(),
    filter: 'all',
    search: '',
    deviceName: localStorage.getItem('landrop_device_name') || '',
    theme: localStorage.getItem('landrop_theme') || 'light',
    soundEnabled: true,
    sse: null,
    hasConnectedOnce: false,
    audioCtx: null
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function initElements() {
    const ids = [
      'hostLabel', 'sseStatusPill', 'sseStatusText', 'clientCountBadge',
      'deviceNameBtn', 'deviceNameLabel', 'soundToggleBtn', 'soundIcon',
      'themeToggleBtn', 'themeIcon', 'wechatBanner', 'dropZone',
      'dropZoneTitle', 'dropZoneSub', 'mediaInput', 'fileInput',
      'uploadQueueBox', 'queueSummaryText', 'clearDoneQueueBtn', 'uploadQueueList',
      'textSendForm', 'textSendInput', 'qrCard', 'toggleQrMobileBtn', 'qrBody',
      'qrImage', 'lanUrlText', 'copyUrlBtn', 'ifaceSelectWrap', 'ifaceSelect',
      'pcSettingsCard', 'saveDirText', 'openFolderBtn', 'pickFolderBtn',
      'editFolderBtn', 'autoDownloadToggle', 'liveSection', 'liveIncomingList',
      'unreadBanner', 'unreadBannerText', 'markAllReadBtn', 'filesTotalCount',
      'refreshBtn', 'filterTabs', 'searchInput', 'fileList', 'filesEmptyState',
      'textsTotalCount', 'textList', 'textsEmptyState', 'previewModal',
      'previewTitle', 'previewMeta', 'previewBody', 'closePreviewBtn',
      'previewRevealBtn', 'previewDownloadBtn', 'toastContainer'
    ];
    ids.forEach((id) => {
      els[id] = $(id);
    });
  }

  // =========================================================================
  // Theme, Device Name & Audio Chime
  // =========================================================================

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem('landrop_theme', state.theme);
    els.themeIcon.textContent = state.theme === 'dark' ? '☀️' : '🌙';
  }

  function applySoundUi() {
    els.soundIcon.textContent = state.soundEnabled ? '🔔' : '🔕';
    els.soundToggleBtn.title = state.soundEnabled ? '提示音：已开启' : '提示音：已静音';
  }

  function playChime() {
    if (!state.soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!state.audioCtx) {
        state.audioCtx = new Ctx();
      }
      if (state.audioCtx.state === 'suspended') {
        state.audioCtx.resume();
      }
      const ctx = state.audioCtx;
      const now = ctx.currentTime;
      playTone(ctx, 784, now, 0.11, 0.08);
      playTone(ctx, 1046.5, now + 0.1, 0.18, 0.09);
    } catch (_) {
      // Ignore autoplay restrictions before user interaction
    }
  }

  function playTone(ctx, freq, startTime, duration, volume) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function getEffectiveDeviceName() {
    if (state.deviceName && state.deviceName.trim()) {
      return state.deviceName.trim();
    }
    if (state.info && state.info.detectedDevice) {
      return state.info.detectedDevice;
    }
    return '我的设备';
  }

  function renderDeviceName() {
    els.deviceNameLabel.textContent = getEffectiveDeviceName();
  }

  // =========================================================================
  // API Helpers & Clipboard
  // =========================================================================

  async function apiJson(url, options) {
    const resp = await fetch(url, options);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || ('请求失败 (' + resp.status + ')'));
    }
    return data;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    }
    return fallbackCopy(text);
  }

  function fallbackCopy(text) {
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('复制失败'));
      } catch (err) {
        document.body.removeChild(ta);
        reject(err);
      }
    });
  }

  function showToast(message, type) {
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = message;
    els.toastContainer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  // =========================================================================
  // Initialization & Server Info
  // =========================================================================

  async function loadInfo() {
    const info = await apiJson('/api/info');
    state.info = info;
    state.soundEnabled = info.soundEnabled !== false;
    applySoundUi();
    renderDeviceName();

    els.hostLabel.textContent = (info.isLocalPc ? '本机电脑端 · ' : '已连接电脑 · ') + info.hostname;
    updateClientCount(info.onlineClients);

    if (info.isWeChat) {
      els.wechatBanner.classList.remove('hidden');
    }

    if (info.isLocalPc) {
      els.pcSettingsCard.classList.remove('hidden');
      els.saveDirText.textContent = info.saveDir;
      els.saveDirText.title = info.saveDir;
      els.autoDownloadToggle.checked = !!info.autoDownloadOnPc;
      els.dropZoneTitle.textContent = '拖放或选择电脑文件发给手机';
      els.dropZoneSub.textContent = '上传后手机刷新或实时列表即可下载预览';
    } else {
      els.pcSettingsCard.classList.add('hidden');
      els.dropZoneTitle.textContent = '选择手机上的照片、视频或文件';
      els.dropZoneSub.textContent = '直传电脑接收目录 · 保持页面开启直到传输完成';
    }

    renderInterfaces(info);
  }

  function renderInterfaces(info) {
    const ifaces = info.interfaces || [];
    els.ifaceSelect.innerHTML = '';

    if (ifaces.length === 0) {
      const opt = document.createElement('option');
      opt.value = info.recommendedIp || '127.0.0.1';
      opt.textContent = opt.value + ' (未检测到局域网网卡)';
      els.ifaceSelect.appendChild(opt);
    } else {
      ifaces.forEach((iface) => {
        const opt = document.createElement('option');
        opt.value = iface.ip;
        const tag = iface.recommended ? ' [推荐]' : '';
        opt.textContent = iface.ip + ' · ' + (iface.displayName || iface.name) + tag;
        els.ifaceSelect.appendChild(opt);
      });
    }

    const currentUrlHost = window.location.hostname;
    const matched = ifaces.find((i) => i.ip === currentUrlHost);
    const initialIp = matched ? matched.ip : (info.recommendedIp || '127.0.0.1');
    els.ifaceSelect.value = initialIp;
    updateQrTarget(initialIp, info.port);
  }

  function updateQrTarget(ip, port) {
    const url = 'http://' + ip + ':' + port;
    els.lanUrlText.textContent = url;
    els.qrImage.src = '/api/qrcode?text=' + encodeURIComponent(url);
  }

  function updateClientCount(count) {
    const n = Number(count) || 0;
    els.clientCountBadge.textContent = n > 0 ? ('· ' + n + ' 台在线') : '';
  }

  async function loadFilesAndTexts() {
    const data = await apiJson('/api/files');
    state.files = data.files || [];
    state.texts = data.texts || [];
    state.remoteUploads.clear();
    (data.activeUploads || []).forEach((up) => {
      state.remoteUploads.set(up.id, up);
    });
    renderAll();
  }

  // =========================================================================
  // SSE Real-time Sync
  // =========================================================================

  function connectSse() {
    if (state.sse) {
      state.sse.close();
    }
    setSseUi('connecting');
    const es = new EventSource('/api/events');
    state.sse = es;

    es.addEventListener('connected', (e) => {
      setSseUi('online');
      const payload = safeJsonParse(e.data);
      if (payload && payload.onlineClients !== undefined) {
        updateClientCount(payload.onlineClients);
      }
      if (state.hasConnectedOnce) {
        loadFilesAndTexts().catch(() => {});
      }
      state.hasConnectedOnce = true;
    });

    es.addEventListener('clients_changed', (e) => {
      const payload = safeJsonParse(e.data);
      if (payload) {
        updateClientCount(payload.onlineClients);
      }
    });

    es.addEventListener('upload_progress', (e) => {
      const up = safeJsonParse(e.data);
      if (!up || !up.id) return;
      if (!state.myUploadIds.has(up.id)) {
        state.remoteUploads.set(up.id, up);
        renderLiveSection();
      }
    });

    es.addEventListener('upload_cancelled', (e) => {
      const up = safeJsonParse(e.data);
      if (up && up.id) {
        state.remoteUploads.delete(up.id);
        renderLiveSection();
      }
    });

    es.addEventListener('file_added', (e) => {
      const file = safeJsonParse(e.data);
      if (!file || !file.id) return;
      if (file.uploadId) {
        state.remoteUploads.delete(file.uploadId);
      }
      if (!state.files.some((f) => f.id === file.id)) {
        state.files.unshift(file);
      }
      renderAll();

      const fromMe = file.uploadId ? state.myUploadIds.has(file.uploadId) : false;
      if (!fromMe && state.info && state.info.isLocalPc && file.source === 'upload') {
        playChime();
        showToast('收到新文件：' + file.originalName, 'success');
        if (state.info.autoDownloadOnPc) {
          triggerBrowserDownload(file);
        }
      }
    });

    es.addEventListener('file_deleted', (e) => {
      const data = safeJsonParse(e.data);
      if (data && data.id) {
        state.files = state.files.filter((f) => f.id !== data.id);
        renderAll();
      }
    });

    es.addEventListener('files_read', (e) => {
      const data = safeJsonParse(e.data);
      if (!data) return;
      const idSet = new Set(data.ids || []);
      state.files.forEach((f) => {
        if (data.all || idSet.has(f.id)) {
          f.isNew = false;
        }
      });
      renderAll();
    });

    es.addEventListener('text_added', (e) => {
      const item = safeJsonParse(e.data);
      if (!item || !item.id) return;
      if (!state.texts.some((t) => t.id === item.id)) {
        state.texts.unshift(item);
        renderTexts();
        if (state.info && state.info.isLocalPc) {
          playChime();
          showToast('收到一条新文字消息', 'success');
        }
      }
    });

    es.addEventListener('text_deleted', (e) => {
      const data = safeJsonParse(e.data);
      if (data && data.id) {
        state.texts = state.texts.filter((t) => t.id !== data.id);
        renderTexts();
      }
    });

    es.addEventListener('config_changed', (e) => {
      const cfg = safeJsonParse(e.data);
      if (!cfg || !state.info) return;
      state.info.saveDir = cfg.saveDir;
      state.info.autoDownloadOnPc = !!cfg.autoDownloadOnPc;
      state.soundEnabled = cfg.soundEnabled !== false;
      applySoundUi();
      if (state.info.isLocalPc) {
        els.saveDirText.textContent = cfg.saveDir;
        els.saveDirText.title = cfg.saveDir;
        els.autoDownloadToggle.checked = !!cfg.autoDownloadOnPc;
      }
      if (cfg.dirChanged) {
        loadFilesAndTexts().catch(() => {});
      }
    });

    es.onerror = () => {
      setSseUi('offline');
    };
  }

  function setSseUi(status) {
    els.sseStatusPill.classList.remove('online', 'offline');
    if (status === 'online') {
      els.sseStatusPill.classList.add('online');
      els.sseStatusText.textContent = '实时已连接';
    } else if (status === 'offline') {
      els.sseStatusPill.classList.add('offline');
      els.sseStatusText.textContent = '重连中...';
    } else {
      els.sseStatusText.textContent = '连接中';
    }
  }

  function safeJsonParse(str) {
    try {
      return JSON.parse(str);
    } catch (_) {
      return null;
    }
  }

  function triggerBrowserDownload(file) {
    const a = document.createElement('a');
    a.href = '/api/files/' + encodeURIComponent(file.id) + '/content?download=1';
    a.download = file.originalName || 'download';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // =========================================================================
  // Upload Queue (Streaming XHR)
  // =========================================================================

  function enqueueFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const id = 'up-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      state.myUploadIds.add(id);
      state.localQueue.push({
        id: id,
        file: file,
        name: file.name || ('文件_' + (i + 1)),
        size: file.size || 0,
        loaded: 0,
        percent: 0,
        speedBps: 0,
        status: 'pending', // pending | uploading | done | error | cancelled
        error: '',
        xhr: null
      });
    }
    renderQueue();
    processUploadQueue();
  }

  function processUploadQueue() {
    if (state.isUploading) return;
    const next = state.localQueue.find((item) => item.status === 'pending');
    if (!next) {
      renderQueue();
      return;
    }
    state.isUploading = true;
    next.status = 'uploading';
    renderQueue();

    const xhr = new XMLHttpRequest();
    next.xhr = xhr;
    const startedAt = Date.now();
    const url = '/api/upload?name=' + encodeURIComponent(next.name)
      + '&device=' + encodeURIComponent(getEffectiveDeviceName())
      + '&id=' + encodeURIComponent(next.id);

    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        next.loaded = evt.loaded;
        next.size = evt.total || next.size;
        next.percent = next.size > 0 ? Math.min(100, Math.round((evt.loaded * 100) / next.size)) : 0;
        const elapsed = Math.max(0.1, (Date.now() - startedAt) / 1000);
        next.speedBps = evt.loaded / elapsed;
        renderQueue();
      }
    };

    xhr.onload = () => {
      state.isUploading = false;
      next.xhr = null;
      if (xhr.status >= 200 && xhr.status < 300) {
        next.status = 'done';
        next.percent = 100;
        next.loaded = next.size;
        const created = safeJsonParse(xhr.responseText);
        if (created && created.id && !state.files.some((f) => f.id === created.id)) {
          state.files.unshift(created);
          renderAll();
        }
        const remaining = state.localQueue.some((i) => i.status === 'pending');
        if (!remaining) {
          showToast('上传完成，已同步到电脑', 'success');
        }
      } else {
        const errObj = safeJsonParse(xhr.responseText);
        next.status = 'error';
        next.error = (errObj && errObj.error) ? errObj.error : ('上传失败 (' + xhr.status + ')');
        showToast(next.name + ': ' + next.error, 'error');
      }
      renderQueue();
      processUploadQueue();
    };

    xhr.onerror = () => {
      state.isUploading = false;
      next.xhr = null;
      next.status = 'error';
      next.error = '网络连接中断';
      renderQueue();
      processUploadQueue();
    };

    xhr.onabort = () => {
      state.isUploading = false;
      next.xhr = null;
      next.status = 'cancelled';
      renderQueue();
      processUploadQueue();
    };

    xhr.send(next.file);
  }

  function renderQueue() {
    if (state.localQueue.length === 0) {
      els.uploadQueueBox.classList.add('hidden');
      return;
    }
    els.uploadQueueBox.classList.remove('hidden');

    const total = state.localQueue.length;
    const done = state.localQueue.filter((i) => i.status === 'done').length;
    const uploadingIdx = state.localQueue.findIndex((i) => i.status === 'uploading');
    if (uploadingIdx >= 0) {
      els.queueSummaryText.textContent = '正在上传 ' + (done + 1) + ' / ' + total;
    } else {
      els.queueSummaryText.textContent = '已完成 ' + done + ' / ' + total;
    }

    els.uploadQueueList.innerHTML = '';
    state.localQueue.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'queue-item';

      const top = document.createElement('div');
      top.className = 'queue-item-top';

      const name = document.createElement('span');
      name.className = 'queue-item-name';
      name.textContent = item.name;
      top.appendChild(name);

      const actionWrap = document.createElement('span');
      if (item.status === 'uploading' || item.status === 'pending') {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'text-btn';
        cancelBtn.textContent = '取消';
        cancelBtn.onclick = () => {
          if (item.xhr) {
            item.xhr.abort();
          } else {
            item.status = 'cancelled';
            renderQueue();
          }
        };
        actionWrap.appendChild(cancelBtn);
      } else if (item.status === 'error' || item.status === 'cancelled') {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'text-btn';
        retryBtn.textContent = '重试';
        retryBtn.onclick = () => {
          item.status = 'pending';
          item.error = '';
          item.loaded = 0;
          item.percent = 0;
          renderQueue();
          processUploadQueue();
        };
        actionWrap.appendChild(retryBtn);
      }
      top.appendChild(actionWrap);
      row.appendChild(top);

      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = 'progress-fill'
        + (item.status === 'done' ? ' done' : '')
        + (item.status === 'error' ? ' error' : '');
      fill.style.width = item.percent + '%';
      track.appendChild(fill);
      row.appendChild(track);

      const meta = document.createElement('div');
      meta.className = 'queue-item-meta';
      const leftMeta = document.createElement('span');
      if (item.status === 'done') {
        leftMeta.textContent = '已同步 · ' + formatBytes(item.size);
      } else if (item.status === 'uploading') {
        leftMeta.textContent = formatBytes(item.loaded) + ' / ' + formatBytes(item.size)
          + ' · ' + formatSpeed(item.speedBps);
      } else if (item.status === 'pending') {
        leftMeta.textContent = '排队等待 · ' + formatBytes(item.size);
      } else if (item.status === 'cancelled') {
        leftMeta.textContent = '已取消';
      } else {
        leftMeta.textContent = item.error || '上传失败';
      }

      const rightMeta = document.createElement('span');
      rightMeta.textContent = item.percent + '%';
      meta.appendChild(leftMeta);
      meta.appendChild(rightMeta);
      row.appendChild(meta);

      els.uploadQueueList.appendChild(row);
    });
  }

  // =========================================================================
  // Rendering: Live Incoming, Files, Texts
  // =========================================================================

  function renderAll() {
    renderLiveSection();
    renderFiles();
    renderTexts();
  }

  function renderLiveSection() {
    const incoming = Array.from(state.remoteUploads.values());
    const unreadCount = state.files.filter((f) => f.isNew).length;

    if (incoming.length === 0 && unreadCount === 0) {
      els.liveSection.classList.add('hidden');
      return;
    }
    els.liveSection.classList.remove('hidden');

    els.liveIncomingList.innerHTML = '';
    incoming.forEach((up) => {
      const card = document.createElement('div');
      card.className = 'live-incoming-card';

      const top = document.createElement('div');
      top.className = 'live-incoming-top';
      const title = document.createElement('span');
      title.textContent = '⬇️ 正在接收 [' + (up.device || '手机') + ']: ' + up.name;
      const pct = document.createElement('span');
      pct.textContent = (up.percent || 0) + '% · ' + formatSpeed(up.speedBps || 0);
      top.appendChild(title);
      top.appendChild(pct);
      card.appendChild(top);

      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = (up.percent || 0) + '%';
      track.appendChild(fill);
      card.appendChild(track);

      els.liveIncomingList.appendChild(card);
    });

    if (unreadCount > 0) {
      els.unreadBanner.classList.remove('hidden');
      els.unreadBannerText.textContent = '✨ 新收到 ' + unreadCount + ' 个文件，已自动保存到电脑接收目录';
    } else {
      els.unreadBanner.classList.add('hidden');
    }
  }

  function renderFiles() {
    els.filesTotalCount.textContent = state.files.length;
    const kw = state.search.trim().toLowerCase();

    const filtered = state.files.filter((f) => {
      if (state.filter !== 'all' && getFileCategory(f) !== state.filter) {
        return false;
      }
      if (kw) {
        const hay = ((f.originalName || '') + ' ' + (f.device || '')).toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    els.fileList.innerHTML = '';
    if (filtered.length === 0) {
      els.filesEmptyState.classList.remove('hidden');
      els.fileList.appendChild(els.filesEmptyState);
      return;
    }

    const isLocalPc = state.info && state.info.isLocalPc;

    filtered.forEach((file) => {
      const item = document.createElement('div');
      item.className = 'file-item' + (file.isNew ? ' is-new' : '');

      const main = document.createElement('div');
      main.className = 'file-main';

      const thumb = document.createElement('div');
      thumb.className = 'file-thumb';
      thumb.onclick = () => openPreview(file);
      if (isThumbImage(file.originalName, file.mimeType)) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.src = '/api/files/' + encodeURIComponent(file.id) + '/content';
        img.alt = file.originalName;
        thumb.appendChild(img);
      } else {
        thumb.textContent = getExtBadge(file.originalName);
      }
      main.appendChild(thumb);

      const info = document.createElement('div');
      info.className = 'file-info';

      const nameRow = document.createElement('div');
      nameRow.className = 'file-name-row';
      const nameEl = document.createElement('span');
      nameEl.className = 'file-name';
      nameEl.textContent = file.originalName;
      nameEl.title = file.originalName;
      nameEl.onclick = () => openPreview(file);
      nameRow.appendChild(nameEl);

      if (file.isNew) {
        const badge = document.createElement('span');
        badge.className = 'new-badge';
        badge.textContent = '新收到';
        nameRow.appendChild(badge);
      }
      info.appendChild(nameRow);

      const meta = document.createElement('div');
      meta.className = 'file-meta';
      const sizeSpan = document.createElement('span');
      sizeSpan.textContent = formatBytes(file.size);
      const devSpan = document.createElement('span');
      devSpan.className = 'device-pill';
      devSpan.textContent = file.device || '未知设备';
      const timeSpan = document.createElement('span');
      timeSpan.textContent = formatTime(file.uploadedAt);
      meta.appendChild(sizeSpan);
      meta.appendChild(devSpan);
      meta.appendChild(timeSpan);
      info.appendChild(meta);

      main.appendChild(info);
      item.appendChild(main);

      const actions = document.createElement('div');
      actions.className = 'file-actions';

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn btn-secondary btn-xs';
      previewBtn.textContent = '预览';
      previewBtn.onclick = () => openPreview(file);
      actions.appendChild(previewBtn);

      if (isLocalPc) {
        const revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'btn btn-secondary btn-xs';
        revealBtn.textContent = '定位';
        revealBtn.title = '在电脑文件夹中选中此文件';
        revealBtn.onclick = () => revealFile(file);
        actions.appendChild(revealBtn);
      }

      const dlLink = document.createElement('a');
      dlLink.className = 'btn btn-primary btn-xs';
      dlLink.href = '/api/files/' + encodeURIComponent(file.id) + '/content?download=1';
      dlLink.download = file.originalName;
      dlLink.textContent = '下载';
      dlLink.onclick = () => {
        if (file.isNew) {
          markRead(file.id);
        }
        if (state.info && state.info.isWeChat) {
          showToast('若微信内无法保存，请点击右上角在系统浏览器打开下载', '');
        }
      };
      actions.appendChild(dlLink);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-xs';
      delBtn.textContent = '删除';
      delBtn.onclick = () => deleteFile(file);
      actions.appendChild(delBtn);

      item.appendChild(actions);
      els.fileList.appendChild(item);
    });
  }

  function renderTexts() {
    els.textsTotalCount.textContent = state.texts.length;
    els.textList.innerHTML = '';

    if (state.texts.length === 0) {
      els.textsEmptyState.classList.remove('hidden');
      els.textList.appendChild(els.textsEmptyState);
      return;
    }

    state.texts.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'text-item';

      const content = document.createElement('div');
      content.className = 'text-item-content';
      appendLinkifiedText(content, item.text || '');
      card.appendChild(content);

      const footer = document.createElement('div');
      footer.className = 'text-item-footer';

      const meta = document.createElement('span');
      meta.textContent = (item.device || '设备') + ' · ' + formatTime(item.createdAt);
      footer.appendChild(meta);

      const btns = document.createElement('div');
      btns.className = 'file-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary btn-xs';
      copyBtn.textContent = '复制';
      copyBtn.onclick = () => {
        copyText(item.text).then(
          () => showToast('已复制到剪贴板', 'success'),
          () => showToast('复制失败，请长按手动选择', 'error')
        );
      };
      btns.appendChild(copyBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-xs';
      delBtn.textContent = '删除';
      delBtn.onclick = () => deleteText(item.id);
      btns.appendChild(delBtn);

      footer.appendChild(btns);
      card.appendChild(footer);
      els.textList.appendChild(card);
    });
  }

  function appendLinkifiedText(container, text) {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    let lastIdx = 0;
    let match;
    while ((match = urlRegex.exec(text)) !== null) {
      if (match.index > lastIdx) {
        container.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const url = match[0];
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = url;
      container.appendChild(a);
      lastIdx = match.index + url.length;
    }
    if (lastIdx < text.length) {
      container.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  // =========================================================================
  // Preview Modal
  // =========================================================================

  function openPreview(file) {
    if (file.isNew) {
      markRead(file.id);
    }

    els.previewTitle.textContent = file.originalName;
    els.previewMeta.textContent = formatBytes(file.size) + ' · ' + (file.device || '') + ' · ' + formatTime(file.uploadedAt);

    const contentUrl = '/api/files/' + encodeURIComponent(file.id) + '/content';
    els.previewDownloadBtn.href = contentUrl + '?download=1';
    els.previewDownloadBtn.download = file.originalName;

    if (state.info && state.info.isLocalPc) {
      els.previewRevealBtn.classList.remove('hidden');
      els.previewRevealBtn.onclick = () => revealFile(file);
    } else {
      els.previewRevealBtn.classList.add('hidden');
    }

    els.previewBody.innerHTML = '';
    const ext = getExt(file.originalName);

    if (isThumbImage(file.originalName, file.mimeType)) {
      const img = document.createElement('img');
      img.src = contentUrl;
      img.alt = file.originalName;
      els.previewBody.appendChild(img);
    } else if (['mp4', 'm4v', 'webm', 'mov'].includes(ext)) {
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = contentUrl;
      els.previewBody.appendChild(video);
    } else if (['mp3', 'm4a', 'wav', 'ogg', 'aac', 'flac'].includes(ext)) {
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.src = contentUrl;
      els.previewBody.appendChild(audio);
    } else if (ext === 'pdf') {
      const iframe = document.createElement('iframe');
      iframe.src = contentUrl;
      els.previewBody.appendChild(iframe);
    } else if (['txt', 'md', 'csv', 'json', 'xml', 'log', 'html', 'css', 'js'].includes(ext) && file.size <= 2 * 1024 * 1024) {
      const pre = document.createElement('pre');
      pre.textContent = '加载文本中...';
      els.previewBody.appendChild(pre);
      fetch(contentUrl)
        .then((r) => r.text())
        .then((txt) => {
          pre.textContent = txt;
        })
        .catch(() => {
          pre.textContent = '文本加载失败，请点击下方下载。';
        });
    } else {
      const box = document.createElement('div');
      box.className = 'empty-state';
      const icon = document.createElement('div');
      icon.className = 'empty-icon';
      icon.textContent = '📄';
      const title = document.createElement('div');
      title.className = 'empty-title';
      title.textContent = getExtBadge(file.originalName) + ' 文件暂不支持浏览器内直接预览';
      const sub = document.createElement('div');
      sub.className = 'empty-sub';
      sub.textContent = state.info && state.info.isLocalPc
        ? '已保存在电脑接收目录中，可点击下方「在文件夹中定位」用系统应用打开。'
        : '请点击下方「下载文件」后使用手机对应应用打开。';
      box.appendChild(icon);
      box.appendChild(title);
      box.appendChild(sub);
      els.previewBody.appendChild(box);
    }

    els.previewModal.classList.remove('hidden');
  }

  function closePreview() {
    els.previewModal.classList.add('hidden');
    els.previewBody.innerHTML = '';
  }

  // =========================================================================
  // Actions
  // =========================================================================

  function markRead(id) {
    apiJson('/api/files/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(id ? { id: id } : { all: true })
    }).catch(() => {});
  }

  async function revealFile(file) {
    try {
      await apiJson('/api/reveal-file?id=' + encodeURIComponent(file.id), { method: 'POST' });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteFile(file) {
    if (!window.confirm('确定删除文件 "' + file.originalName + '" 吗？（将同时从电脑接收目录删除）')) {
      return;
    }
    try {
      await apiJson('/api/files/' + encodeURIComponent(file.id), { method: 'DELETE' });
      state.files = state.files.filter((f) => f.id !== file.id);
      renderAll();
      showToast('已删除 ' + file.originalName, '');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteText(id) {
    try {
      await apiJson('/api/texts/' + encodeURIComponent(id), { method: 'DELETE' });
      state.texts = state.texts.filter((t) => t.id !== id);
      renderTexts();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // =========================================================================
  // Utilities & Formatting
  // =========================================================================

  function getExt(name) {
    if (!name) return '';
    const dot = name.lastIndexOf('.');
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  }

  function getExtBadge(name) {
    const ext = getExt(name);
    if (!ext) return 'FILE';
    return ext.slice(0, 5).toUpperCase();
  }

  function isThumbImage(name, mime) {
    const ext = getExt(name);
    if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
      return true;
    }
    return mime && mime.startsWith('image/') && ext !== 'heic' && ext !== 'heif';
  }

  function getFileCategory(file) {
    const ext = getExt(file.originalName);
    const mime = file.mimeType || '';
    if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg', 'heic', 'heif'].includes(ext)) {
      return 'image';
    }
    if (mime.startsWith('video/') || ['mp4', 'm4v', 'mov', 'webm', 'avi', 'mkv'].includes(ext)) {
      return 'video';
    }
    if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'rtf'].includes(ext)) {
      return 'doc';
    }
    return 'other';
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MB';
    return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function formatSpeed(bps) {
    const n = Number(bps) || 0;
    if (n <= 0) return '0 KB/s';
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB/s';
    return (n / (1024 * 1024)).toFixed(1) + ' MB/s';
  }

  function formatTime(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    const pad = (v) => String(v).padStart(2, '0');
    const now = new Date();
    const sameDay = d.getFullYear() === now.getFullYear()
      && d.getMonth() === now.getMonth()
      && d.getDate() === now.getDate();
    if (sameDay) {
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================

  function bindEvents() {
    els.themeToggleBtn.onclick = () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    };

    els.soundToggleBtn.onclick = async () => {
      state.soundEnabled = !state.soundEnabled;
      applySoundUi();
      if (state.info && state.info.isLocalPc) {
        apiJson('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ soundEnabled: state.soundEnabled })
        }).catch(() => {});
      }
      if (state.soundEnabled) {
        playChime();
      }
    };

    els.deviceNameBtn.onclick = () => {
      const next = window.prompt('设置当前设备显示名称（方便电脑端区分手机）：', getEffectiveDeviceName());
      if (next !== null) {
        state.deviceName = next.trim();
        localStorage.setItem('landrop_device_name', state.deviceName);
        renderDeviceName();
      }
    };

    // File pickers
    els.mediaInput.onchange = (e) => {
      enqueueFiles(e.target.files);
      e.target.value = '';
    };
    els.fileInput.onchange = (e) => {
      enqueueFiles(e.target.files);
      e.target.value = '';
    };

    // Drag & Drop
    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      els.dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.dropZone.classList.remove('drag-over');
      });
    });
    els.dropZone.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files) {
        enqueueFiles(e.dataTransfer.files);
      }
    });

    els.clearDoneQueueBtn.onclick = () => {
      state.localQueue = state.localQueue.filter((i) => i.status === 'pending' || i.status === 'uploading');
      renderQueue();
    };

    // Text send
    els.textSendForm.onsubmit = async (e) => {
      e.preventDefault();
      const val = els.textSendInput.value.trim();
      if (!val) return;
      try {
        const created = await apiJson('/api/texts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: val, device: getEffectiveDeviceName() })
        });
        els.textSendInput.value = '';
        if (created && created.id && !state.texts.some((t) => t.id === created.id)) {
          state.texts.unshift(created);
          renderTexts();
        }
        showToast('文字已同步', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    // QR Controls
    els.ifaceSelect.onchange = () => {
      if (state.info) {
        updateQrTarget(els.ifaceSelect.value, state.info.port);
      }
    };

    els.copyUrlBtn.onclick = () => {
      copyText(els.lanUrlText.textContent).then(
        () => showToast('局域网地址已复制', 'success'),
        () => showToast('复制失败，请手动选中复制', 'error')
      );
    };

    // Mobile default collapse for QR card
    if (window.innerWidth < 960) {
      els.qrBody.classList.add('collapsed');
      els.toggleQrMobileBtn.textContent = '展开二维码';
    }
    els.toggleQrMobileBtn.onclick = () => {
      const collapsed = els.qrBody.classList.toggle('collapsed');
      els.toggleQrMobileBtn.textContent = collapsed ? '展开二维码' : '收起二维码';
    };

    // PC settings controls
    els.openFolderBtn.onclick = async () => {
      try {
        await apiJson('/api/open-folder', { method: 'POST' });
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    els.pickFolderBtn.onclick = async () => {
      try {
        showToast('正在打开系统目录选择窗口...', '');
        const res = await apiJson('/api/pick-folder', { method: 'POST' });
        if (!res.cancelled && res.path) {
          await saveDirectoryPath(res.path);
        }
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    els.editFolderBtn.onclick = async () => {
      const current = state.info ? state.info.saveDir : '';
      const next = window.prompt('请输入电脑端文件接收保存路径：', current);
      if (next !== null && next.trim()) {
        await saveDirectoryPath(next.trim());
      }
    };

    els.autoDownloadToggle.onchange = async () => {
      try {
        await apiJson('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ autoDownloadOnPc: els.autoDownloadToggle.checked })
        });
        showToast(els.autoDownloadToggle.checked ? '已开启新文件自动浏览器下载' : '已关闭自动浏览器下载', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    // Filter & Search & Refresh
    els.filterTabs.onclick = (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      els.filterTabs.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
      state.filter = btn.getAttribute('data-filter') || 'all';
      renderFiles();
    };

    els.searchInput.oninput = () => {
      state.search = els.searchInput.value;
      renderFiles();
    };

    els.refreshBtn.onclick = () => {
      loadFilesAndTexts()
        .then(() => showToast('已与电脑目录同步', 'success'))
        .catch((err) => showToast(err.message, 'error'));
    };

    els.markAllReadBtn.onclick = () => markRead(null);

    // Preview Modal close
    els.closePreviewBtn.onclick = closePreview;
    els.previewModal.onclick = (e) => {
      if (e.target === els.previewModal) {
        closePreview();
      }
    };
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.previewModal.classList.contains('hidden')) {
        closePreview();
      }
    });
  }

  async function saveDirectoryPath(path) {
    try {
      const res = await apiJson('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ saveDir: path })
      });
      if (state.info) {
        state.info.saveDir = res.saveDir;
      }
      els.saveDirText.textContent = res.saveDir;
      els.saveDirText.title = res.saveDir;
      await loadFilesAndTexts();
      showToast('接收目录已更新', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // =========================================================================
  // Boot
  // =========================================================================

  async function boot() {
    initElements();
    applyTheme(state.theme);
    bindEvents();
    try {
      await loadInfo();
      await loadFilesAndTexts();
      connectSse();
    } catch (err) {
      showToast('初始化连接失败: ' + err.message, 'error');
      setSseUi('offline');
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
