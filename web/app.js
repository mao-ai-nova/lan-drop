(function () {
  'use strict';

  const I18N = {
    zh: {
      pageTitle: '局域网快传 · LAN Drop',
      brandTitle: '局域网快传',
      connectingService: '正在连接服务...',
      localPcPrefix: '本机电脑端 · ',
      connectedPcPrefix: '已连接电脑 · ',
      sseStatusTitle: '实时同步状态',
      statusConnecting: '连接中',
      statusOnline: '实时已连接',
      statusOffline: '重连中...',
      onlineClientsCount: '· {n} 台在线',
      langAutoOpt: '🌐 自动 (IP)',
      deviceBtnTitle: '修改当前设备显示名称',
      defaultDevice: '本设备',
      myDeviceFallback: '我的设备',
      unknownDevice: '未知设备',
      pcLocalFolder: '电脑本地目录',
      soundBtnTitle: '切换新文件提示音',
      soundOnTitle: '提示音：已开启',
      soundOffTitle: '提示音：已静音',
      themeBtnTitle: '切换深浅色主题',
      wechatBanner: '当前在微信内置浏览器中打开，上传文件可直接使用；如需下载保存文件至手机本地，建议点击右上角「···」选择在系统浏览器打开。',
      sendFilesTitle: '发送文件',
      sendFilesChip: '支持大视频 · 原画无压缩',
      dropTitlePhone: '选择手机上的照片、视频或文件',
      dropSubPhone: '直传电脑接收目录 · 保持页面开启直到传输完成',
      dropTitlePc: '拖放或选择电脑文件发给手机',
      dropSubPc: '上传后手机刷新或实时列表即可下载预览',
      pickMediaBtn: '🖼️ 选照片 / 视频',
      pickAnyFileBtn: '📁 选任意文件',
      clearDoneBtn: '清除已完成',
      sendTextTitle: '快传文字 / 链接',
      sendTextChip: '即时同步剪贴板',
      textInputPlaceholder: '输入或粘贴要发给电脑/手机的文字、网址、口令...',
      sendTextBtn: '发送文字',
      qrTitle: '手机扫码连接',
      expandQr: '展开二维码',
      collapseQr: '收起二维码',
      copyBtn: '复制',
      lanAdapterLabel: '局域网网卡：',
      noAdapterOption: '{ip} (未检测到局域网网卡)',
      recommendedTag: ' [推荐]',
      refreshGeoTitle: '重新检测公网 IP',
      geoChecking: '正在检测公网 IP 语言...',
      geoDetected: '公网 IP: {ip} ({country}) · 自动{langLabel}',
      geoOfflineFallback: '未检测到公网 IP · 已按浏览器语言显示',
      langNameZh: '中文',
      langNameEn: '英文',
      qrTipsHtml: '手机与电脑连接<strong>同一个 Wi-Fi</strong>，用 iPhone 相机、安卓相机或微信扫一扫即可打开。',
      troubleshootSummary: '手机扫不出来或打不开？点此排查',
      troubleshoot1: '确认手机和电脑在同一局域网（未开启隔离的访客 Wi-Fi）。',
      troubleshoot2Html: '若上方下拉有多个 IP，可切换尝试 <code>192.168.x.x</code> 开头的 Wi-Fi 地址。',
      troubleshoot3Html: '若电脑开启了防火墙拦截，请右键运行目录中的 <code>配置防火墙放行.bat</code>。',
      pcDirTitle: '电脑接收目录',
      localControlChip: '本机控制',
      saveDirLabel: '已接收文件自动保存至：',
      openFolderBtn: '📂 打开接收文件夹',
      pickFolderBtn: '更改目录',
      editFolderBtn: '手动输入',
      editFolderTitle: '手动输入路径',
      autoDownloadLabel: '新文件自动触发浏览器下载',
      autoDownloadNote: '文件默认已直接写入上方电脑目录，通常无需再重复触发浏览器下载。',
      markAllReadBtn: '全部标为已读',
      syncedFilesTitle: '已同步文件',
      refreshSyncBtn: '↻ 刷新同步',
      refreshSyncTitle: '与电脑接收目录重新同步',
      filterAll: '全部',
      filterImage: '图片',
      filterVideo: '视频',
      filterDoc: '文档',
      filterOther: '其他',
      searchPlaceholder: '搜索文件名或设备...',
      emptyFilesTitle: '暂无同步文件',
      emptyFilesSub: '用手机扫码打开此页面后，选择照片或文件上传，电脑端会实时收到并保存。',
      textsTitle: '文字与链接记录',
      emptyTexts: '暂无文字记录，在左侧输入框发送即可在手机和电脑间秒传文本。',
      previewRevealBtn: '📂 在文件夹中定位',
      previewDownloadBtn: '⬇ 下载文件',
      fileFallbackName: '文件_{n}',
      toastNewFile: '收到新文件：{name}',
      toastNewText: '收到一条新文字消息',
      toastUploadDone: '上传完成，已同步到电脑',
      toastUploadFail: '上传失败 ({status})',
      toastNetError: '网络连接中断',
      toastCopyOk: '已复制到剪贴板',
      toastCopyFail: '复制失败，请长按手动选择',
      toastLanCopied: '局域网地址已复制',
      toastLanCopyFail: '复制失败，请手动选中复制',
      toastTextSynced: '文字已同步',
      toastDirSynced: '已与电脑目录同步',
      toastDirUpdated: '接收目录已更新',
      toastPickingFolder: '正在打开系统目录选择窗口...',
      toastAutoDlOn: '已开启新文件自动浏览器下载',
      toastAutoDlOff: '已关闭自动浏览器下载',
      toastDeleted: '已删除 {name}',
      toastInitFail: '初始化连接失败: {msg}',
      toastWechatDlTip: '若微信内无法保存，请点击右上角在系统浏览器打开下载',
      toastGeoRefreshed: '已根据公网 IP ({country}) 切换为{langLabel}',
      toastGeoUnavailable: '未获取到公网 IP，保留当前语言设置',
      promptDeviceName: '设置当前设备显示名称（方便电脑端区分手机）：',
      promptSaveDir: '请输入电脑端文件接收保存路径：',
      confirmDeleteFile: '确定删除文件 "{name}" 吗？（将同时从电脑接收目录删除）',
      queueUploading: '正在上传 {done} / {total}',
      queueDone: '已完成 {done} / {total}',
      queueCancel: '取消',
      queueRetry: '重试',
      queueStatusDone: '已同步 · {size}',
      queueStatusPending: '排队等待 · {size}',
      queueStatusCancelled: '已取消',
      queueStatusError: '上传失败',
      incomingFrom: '⬇️ 正在接收 [{device}]: {name}',
      unreadBanner: '✨ 新收到 {count} 个文件，已自动保存到电脑接收目录',
      badgeNew: '新收到',
      btnPreview: '预览',
      btnReveal: '定位',
      btnRevealTitle: '在电脑文件夹中选中此文件',
      btnDownload: '下载',
      btnDelete: '删除',
      previewTextLoading: '加载文本中...',
      previewTextFail: '文本加载失败，请点击下方下载。',
      previewUnsupportedTitle: '{ext} 文件暂不支持浏览器内直接预览',
      previewUnsupportedPc: '已保存在电脑接收目录中，可点击下方「在文件夹中定位」用系统应用打开。',
      previewUnsupportedMobile: '请点击下方「下载文件」后使用手机对应应用打开。',
      reqFail: '请求失败 ({status})'
    },
    en: {
      pageTitle: 'LAN Drop · Local File Transfer',
      brandTitle: 'LAN Drop',
      connectingService: 'Connecting to service...',
      localPcPrefix: 'Local PC · ',
      connectedPcPrefix: 'Connected PC · ',
      sseStatusTitle: 'Real-time sync status',
      statusConnecting: 'Connecting',
      statusOnline: 'Live Connected',
      statusOffline: 'Reconnecting...',
      onlineClientsCount: '· {n} online',
      langAutoOpt: '🌐 Auto (IP)',
      deviceBtnTitle: 'Rename this device',
      defaultDevice: 'This Device',
      myDeviceFallback: 'My Device',
      unknownDevice: 'Unknown Device',
      pcLocalFolder: 'Local PC Folder',
      soundBtnTitle: 'Toggle notification chime',
      soundOnTitle: 'Sound: On',
      soundOffTitle: 'Sound: Muted',
      themeBtnTitle: 'Toggle light/dark theme',
      wechatBanner: 'Opened inside WeChat browser: uploads work normally. To save downloaded files to your phone, tap "···" at the top-right and open in your system browser.',
      sendFilesTitle: 'Send Files',
      sendFilesChip: 'Large Videos · Lossless',
      dropTitlePhone: 'Select photos, videos, or files on your phone',
      dropSubPhone: 'Direct upload to PC folder · Keep this page open until complete',
      dropTitlePc: 'Drop or select PC files to send to phone',
      dropSubPc: 'Phones can preview and download immediately once uploaded',
      pickMediaBtn: '🖼️ Photos / Videos',
      pickAnyFileBtn: '📁 Any Files',
      clearDoneBtn: 'Clear Done',
      sendTextTitle: 'Quick Text / Links',
      sendTextChip: 'Instant Clipboard Sync',
      textInputPlaceholder: 'Type or paste text, URLs, or codes to share...',
      sendTextBtn: 'Send Text',
      qrTitle: 'Scan QR on Phone',
      expandQr: 'Show QR Code',
      collapseQr: 'Hide QR Code',
      copyBtn: 'Copy',
      lanAdapterLabel: 'LAN Adapter:',
      noAdapterOption: '{ip} (No LAN adapter detected)',
      recommendedTag: ' [Recommended]',
      refreshGeoTitle: 'Re-detect public IP',
      geoChecking: 'Detecting language via public IP...',
      geoDetected: 'Public IP: {ip} ({country}) · Auto {langLabel}',
      geoOfflineFallback: 'No public IP detected · Using browser language',
      langNameZh: 'Chinese',
      langNameEn: 'English',
      qrTipsHtml: 'Connect phone and PC to the <strong>same Wi-Fi</strong>, then scan with iPhone Camera, Android Camera, or WeChat.',
      troubleshootSummary: 'Cannot scan or open on phone? Troubleshoot',
      troubleshoot1: 'Ensure your phone and PC are on the same LAN (not an isolated guest Wi-Fi).',
      troubleshoot2Html: 'If multiple IPs are listed above, try switching to a Wi-Fi IP starting with <code>192.168.x.x</code>.',
      troubleshoot3Html: 'If Windows Firewall blocks connections, right-click <code>配置防火墙放行.bat</code> and run as Administrator.',
      pcDirTitle: 'PC Receive Folder',
      localControlChip: 'Local Control',
      saveDirLabel: 'Incoming files are auto-saved to:',
      openFolderBtn: '📂 Open Folder',
      pickFolderBtn: 'Change Folder',
      editFolderBtn: 'Enter Path',
      editFolderTitle: 'Enter path manually',
      autoDownloadLabel: 'Auto-trigger browser download for new files',
      autoDownloadNote: 'Files are already saved directly to the PC folder above, so browser download is usually unnecessary.',
      markAllReadBtn: 'Mark All Read',
      syncedFilesTitle: 'Synced Files',
      refreshSyncBtn: '↻ Refresh',
      refreshSyncTitle: 'Re-sync with PC receive folder',
      filterAll: 'All',
      filterImage: 'Images',
      filterVideo: 'Videos',
      filterDoc: 'Docs',
      filterOther: 'Other',
      searchPlaceholder: 'Search filename or device...',
      emptyFilesTitle: 'No synced files yet',
      emptyFilesSub: 'Scan the QR code on your phone and pick photos or files to upload directly to your PC.',
      textsTitle: 'Shared Text & Links',
      emptyTexts: 'No shared text yet. Send a snippet on the left to sync instantly between phone and PC.',
      previewRevealBtn: '📂 Reveal in Folder',
      previewDownloadBtn: '⬇ Download',
      fileFallbackName: 'file_{n}',
      toastNewFile: 'New file received: {name}',
      toastNewText: 'New text message received',
      toastUploadDone: 'Upload complete, synced to PC',
      toastUploadFail: 'Upload failed ({status})',
      toastNetError: 'Network connection interrupted',
      toastCopyOk: 'Copied to clipboard',
      toastCopyFail: 'Copy failed, please select manually',
      toastLanCopied: 'LAN URL copied',
      toastLanCopyFail: 'Copy failed, please copy manually',
      toastTextSynced: 'Text synced',
      toastDirSynced: 'Synced with PC folder',
      toastDirUpdated: 'Receive folder updated',
      toastPickingFolder: 'Opening system folder picker...',
      toastAutoDlOn: 'Auto browser download enabled',
      toastAutoDlOff: 'Auto browser download disabled',
      toastDeleted: 'Deleted {name}',
      toastInitFail: 'Failed to initialize: {msg}',
      toastWechatDlTip: 'If WeChat blocks saving, tap top-right menu and open in your system browser',
      toastGeoRefreshed: 'Switched to {langLabel} based on public IP ({country})',
      toastGeoUnavailable: 'Public IP unavailable, keeping current language',
      promptDeviceName: 'Set device display name (helps identify devices on PC):',
      promptSaveDir: 'Enter the PC receive folder path:',
      confirmDeleteFile: 'Delete "{name}"? (This will also remove it from the PC receive folder)',
      queueUploading: 'Uploading {done} / {total}',
      queueDone: 'Completed {done} / {total}',
      queueCancel: 'Cancel',
      queueRetry: 'Retry',
      queueStatusDone: 'Synced · {size}',
      queueStatusPending: 'Queued · {size}',
      queueStatusCancelled: 'Cancelled',
      queueStatusError: 'Upload failed',
      incomingFrom: '⬇️ Receiving [{device}]: {name}',
      unreadBanner: '✨ {count} new file(s) received and saved to PC folder',
      badgeNew: 'NEW',
      btnPreview: 'Preview',
      btnReveal: 'Reveal',
      btnRevealTitle: 'Select this file in PC Explorer',
      btnDownload: 'Download',
      btnDelete: 'Delete',
      previewTextLoading: 'Loading text...',
      previewTextFail: 'Failed to load text. Please download the file below.',
      previewUnsupportedTitle: '{ext} cannot be previewed directly in the browser',
      previewUnsupportedPc: 'Saved in your PC folder. Click "Reveal in Folder" below to open it with a desktop app.',
      previewUnsupportedMobile: 'Click "Download" below to open it with an app on your phone.',
      reqFail: 'Request failed ({status})'
    }
  };

  const DEVICE_LABEL_EN = {
    '未知设备': 'Unknown Device',
    '电脑本地目录': 'Local PC Folder',
    'Android 手机': 'Android Phone',
    'Windows 电脑': 'Windows PC',
    'Linux 设备': 'Linux Device',
    '浏览器设备': 'Browser Device'
  };

  const state = {
    info: null,
    geo: null,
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
    langMode: localStorage.getItem('landrop_lang_mode') || 'auto',
    activeLang: 'zh',
    soundEnabled: true,
    sse: null,
    sseState: 'connecting',
    hasConnectedOnce: false,
    selectedQrUrl: '',
    audioCtx: null
  };

  const els = {};

  function $(id) {
    return document.getElementById(id);
  }

  function initElements() {
    const ids = [
      'hostLabel', 'sseStatusPill', 'sseStatusText', 'clientCountBadge',
      'langSelect', 'langOptAuto',
      'deviceNameBtn', 'deviceNameLabel', 'soundToggleBtn', 'soundIcon',
      'themeToggleBtn', 'themeIcon', 'wechatBanner', 'dropZone',
      'dropZoneTitle', 'dropZoneSub', 'mediaInput', 'fileInput',
      'uploadQueueBox', 'queueSummaryText', 'clearDoneQueueBtn', 'uploadQueueList',
      'textSendForm', 'textSendInput', 'qrCard', 'toggleQrMobileBtn', 'qrBody',
      'qrImage', 'lanUrlText', 'copyUrlBtn', 'ifaceSelectWrap', 'ifaceSelect',
      'geoStatusRow', 'geoStatusText', 'refreshGeoBtn',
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
  // i18n & Public IP Language Resolution
  // =========================================================================

  function resolveLanguage() {
    if (state.langMode === 'zh' || state.langMode === 'en') {
      return state.langMode;
    }
    if (state.geo && state.geo.detected && (state.geo.language === 'zh' || state.geo.language === 'en')) {
      return state.geo.language;
    }
    const navLang = (navigator.language || (navigator.languages && navigator.languages[0]) || '').toLowerCase();
    if (navLang) {
      return navLang.startsWith('zh') ? 'zh' : 'en';
    }
    if (state.info && (state.info.acceptLanguage === 'zh' || state.info.acceptLanguage === 'en')) {
      return state.info.acceptLanguage;
    }
    return 'zh';
  }

  function t(key, vars) {
    const dict = I18N[state.activeLang] || I18N.zh;
    let str = dict[key];
    if (str === undefined) {
      str = I18N.zh[key] || key;
    }
    if (vars) {
      Object.keys(vars).forEach((k) => {
        str = str.split('{' + k + '}').join(String(vars[k]));
      });
    }
    return str;
  }

  function formatDeviceLabel(raw) {
    if (!raw) return t('unknownDevice');
    if (state.activeLang === 'en' && DEVICE_LABEL_EN[raw]) {
      return DEVICE_LABEL_EN[raw];
    }
    return raw;
  }

  function applyLanguage() {
    state.activeLang = resolveLanguage();
    document.documentElement.lang = state.activeLang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('pageTitle');

    if (els.langSelect) {
      els.langSelect.value = state.langMode;
    }
    if (els.langOptAuto) {
      els.langOptAuto.textContent = t('langAutoOpt');
    }

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      const key = el.getAttribute('data-i18n-html');
      if (key) el.innerHTML = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.placeholder = t(key);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.title = t(key);
    });

    if (els.toggleQrMobileBtn) {
      const collapsed = els.qrBody.classList.contains('collapsed');
      els.toggleQrMobileBtn.textContent = collapsed ? t('expandQr') : t('collapseQr');
    }

    applySoundUi();
    renderDeviceName();
    setSseUi(state.sseState);
    renderHostAndDropLabels();
    renderGeoStatus();
    if (state.info) {
      updateClientCount(state.info.onlineClients);
      renderInterfaces(state.info, true);
    }
    renderQueue();
    renderAll();
  }

  function renderHostAndDropLabels() {
    if (!state.info) {
      els.hostLabel.textContent = t('connectingService');
      return;
    }
    els.hostLabel.textContent = (state.info.isLocalPc ? t('localPcPrefix') : t('connectedPcPrefix')) + state.info.hostname;
    if (state.info.isLocalPc) {
      els.dropZoneTitle.textContent = t('dropTitlePc');
      els.dropZoneSub.textContent = t('dropSubPc');
    } else {
      els.dropZoneTitle.textContent = t('dropTitlePhone');
      els.dropZoneSub.textContent = t('dropSubPhone');
    }
  }

  function renderGeoStatus() {
    if (!els.geoStatusText) return;
    if (!state.geo) {
      els.geoStatusText.textContent = t('geoChecking');
      return;
    }
    if (state.geo.detected) {
      const langLabel = state.geo.language === 'zh' ? t('langNameZh') : t('langNameEn');
      const countryStr = state.geo.countryCode || state.geo.country || '?';
      els.geoStatusText.textContent = t('geoDetected', {
        ip: state.geo.ip || '-',
        country: countryStr,
        langLabel: langLabel
      });
    } else {
      els.geoStatusText.textContent = t('geoOfflineFallback');
    }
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
    els.soundToggleBtn.title = state.soundEnabled ? t('soundOnTitle') : t('soundOffTitle');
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
      return formatDeviceLabel(state.info.detectedDevice);
    }
    return t('myDeviceFallback');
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
      throw new Error(data.error || t('reqFail', { status: resp.status }));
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
        else reject(new Error('copy failed'));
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
    state.geo = info.geo || null;
    state.soundEnabled = info.soundEnabled !== false;

    if (info.isWeChat) {
      els.wechatBanner.classList.remove('hidden');
    }

    if (info.isLocalPc) {
      els.pcSettingsCard.classList.remove('hidden');
      els.saveDirText.textContent = info.saveDir;
      els.saveDirText.title = info.saveDir;
      els.autoDownloadToggle.checked = !!info.autoDownloadOnPc;
    } else {
      els.pcSettingsCard.classList.add('hidden');
    }

    applyLanguage();
  }

  function renderInterfaces(info, preserveSelection) {
    const ifaces = info.interfaces || [];
    const prevValue = preserveSelection ? els.ifaceSelect.value : '';
    els.ifaceSelect.innerHTML = '';

    if (ifaces.length === 0) {
      const opt = document.createElement('option');
      opt.value = info.recommendedIp || '127.0.0.1';
      opt.textContent = t('noAdapterOption', { ip: opt.value });
      els.ifaceSelect.appendChild(opt);
    } else {
      ifaces.forEach((iface) => {
        const opt = document.createElement('option');
        opt.value = iface.ip;
        const tag = iface.recommended ? t('recommendedTag') : '';
        opt.textContent = iface.ip + ' · ' + (iface.displayName || iface.name) + tag;
        els.ifaceSelect.appendChild(opt);
      });
    }

    const currentUrlHost = window.location.hostname;
    const matched = ifaces.find((i) => i.ip === currentUrlHost);
    let initialIp = matched ? matched.ip : (info.recommendedIp || '127.0.0.1');
    if (preserveSelection && prevValue && ifaces.some((i) => i.ip === prevValue)) {
      initialIp = prevValue;
    }
    els.ifaceSelect.value = initialIp;
    updateQrTarget(initialIp, info.port);
  }

  function updateQrTarget(ip, port) {
    const url = 'http://' + ip + ':' + port;
    els.lanUrlText.textContent = url;
    if (state.selectedQrUrl !== url) {
      state.selectedQrUrl = url;
      els.qrImage.src = '/api/qrcode?text=' + encodeURIComponent(url);
    }
  }

  function updateClientCount(count) {
    const n = Number(count) || 0;
    if (state.info) {
      state.info.onlineClients = n;
    }
    els.clientCountBadge.textContent = n > 0 ? t('onlineClientsCount', { n: n }) : '';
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

    es.addEventListener('geo_updated', (e) => {
      const geo = safeJsonParse(e.data);
      if (!geo) return;
      const prevLang = state.activeLang;
      state.geo = geo;
      if (state.langMode === 'auto') {
        applyLanguage();
        if (geo.detected && state.activeLang !== prevLang) {
          const langLabel = state.activeLang === 'zh' ? t('langNameZh') : t('langNameEn');
          showToast(t('toastGeoRefreshed', {
            country: geo.countryCode || geo.country || '-',
            langLabel: langLabel
          }), 'success');
        }
      } else {
        renderGeoStatus();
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
        showToast(t('toastNewFile', { name: file.originalName }), 'success');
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
      if (!state.texts.some((tItem) => tItem.id === item.id)) {
        state.texts.unshift(item);
        renderTexts();
        if (state.info && state.info.isLocalPc) {
          playChime();
          showToast(t('toastNewText'), 'success');
        }
      }
    });

    es.addEventListener('text_deleted', (e) => {
      const data = safeJsonParse(e.data);
      if (data && data.id) {
        state.texts = state.texts.filter((tItem) => tItem.id !== data.id);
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
    state.sseState = status;
    els.sseStatusPill.classList.remove('online', 'offline');
    if (status === 'online') {
      els.sseStatusPill.classList.add('online');
      els.sseStatusText.textContent = t('statusOnline');
    } else if (status === 'offline') {
      els.sseStatusPill.classList.add('offline');
      els.sseStatusText.textContent = t('statusOffline');
    } else {
      els.sseStatusText.textContent = t('statusConnecting');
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
        name: file.name || t('fileFallbackName', { n: i + 1 }),
        size: file.size || 0,
        loaded: 0,
        percent: 0,
        speedBps: 0,
        status: 'pending',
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
          showToast(t('toastUploadDone'), 'success');
        }
      } else {
        const errObj = safeJsonParse(xhr.responseText);
        next.status = 'error';
        next.error = (errObj && errObj.error) ? errObj.error : t('toastUploadFail', { status: xhr.status });
        showToast(next.name + ': ' + next.error, 'error');
      }
      renderQueue();
      processUploadQueue();
    };

    xhr.onerror = () => {
      state.isUploading = false;
      next.xhr = null;
      next.status = 'error';
      next.error = t('toastNetError');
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
      els.queueSummaryText.textContent = t('queueUploading', { done: done + 1, total: total });
    } else {
      els.queueSummaryText.textContent = t('queueDone', { done: done, total: total });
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
        cancelBtn.textContent = t('queueCancel');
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
        retryBtn.textContent = t('queueRetry');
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
        leftMeta.textContent = t('queueStatusDone', { size: formatBytes(item.size) });
      } else if (item.status === 'uploading') {
        leftMeta.textContent = formatBytes(item.loaded) + ' / ' + formatBytes(item.size)
          + ' · ' + formatSpeed(item.speedBps);
      } else if (item.status === 'pending') {
        leftMeta.textContent = t('queueStatusPending', { size: formatBytes(item.size) });
      } else if (item.status === 'cancelled') {
        leftMeta.textContent = t('queueStatusCancelled');
      } else {
        leftMeta.textContent = item.error || t('queueStatusError');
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
      title.textContent = t('incomingFrom', {
        device: formatDeviceLabel(up.device || ''),
        name: up.name
      });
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
      els.unreadBannerText.textContent = t('unreadBanner', { count: unreadCount });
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
        const devLabel = formatDeviceLabel(f.device || '');
        const hay = ((f.originalName || '') + ' ' + (f.device || '') + ' ' + devLabel).toLowerCase();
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
        badge.textContent = t('badgeNew');
        nameRow.appendChild(badge);
      }
      info.appendChild(nameRow);

      const meta = document.createElement('div');
      meta.className = 'file-meta';
      const sizeSpan = document.createElement('span');
      sizeSpan.textContent = formatBytes(file.size);
      const devSpan = document.createElement('span');
      devSpan.className = 'device-pill';
      devSpan.textContent = file.source === 'pc_folder' ? t('pcLocalFolder') : formatDeviceLabel(file.device);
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
      previewBtn.textContent = t('btnPreview');
      previewBtn.onclick = () => openPreview(file);
      actions.appendChild(previewBtn);

      if (isLocalPc) {
        const revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'btn btn-secondary btn-xs';
        revealBtn.textContent = t('btnReveal');
        revealBtn.title = t('btnRevealTitle');
        revealBtn.onclick = () => revealFile(file);
        actions.appendChild(revealBtn);
      }

      const dlLink = document.createElement('a');
      dlLink.className = 'btn btn-primary btn-xs';
      dlLink.href = '/api/files/' + encodeURIComponent(file.id) + '/content?download=1';
      dlLink.download = file.originalName;
      dlLink.textContent = t('btnDownload');
      dlLink.onclick = () => {
        if (file.isNew) {
          markRead(file.id);
        }
        if (state.info && state.info.isWeChat) {
          showToast(t('toastWechatDlTip'), '');
        }
      };
      actions.appendChild(dlLink);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-xs';
      delBtn.textContent = t('btnDelete');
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
      meta.textContent = formatDeviceLabel(item.device) + ' · ' + formatTime(item.createdAt);
      footer.appendChild(meta);

      const btns = document.createElement('div');
      btns.className = 'file-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary btn-xs';
      copyBtn.textContent = t('copyBtn');
      copyBtn.onclick = () => {
        copyText(item.text).then(
          () => showToast(t('toastCopyOk'), 'success'),
          () => showToast(t('toastCopyFail'), 'error')
        );
      };
      btns.appendChild(copyBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger btn-xs';
      delBtn.textContent = t('btnDelete');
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
    els.previewMeta.textContent = formatBytes(file.size)
      + ' · ' + formatDeviceLabel(file.device)
      + ' · ' + formatTime(file.uploadedAt);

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
      pre.textContent = t('previewTextLoading');
      els.previewBody.appendChild(pre);
      fetch(contentUrl)
        .then((r) => r.text())
        .then((txt) => {
          pre.textContent = txt;
        })
        .catch(() => {
          pre.textContent = t('previewTextFail');
        });
    } else {
      const box = document.createElement('div');
      box.className = 'empty-state';
      const icon = document.createElement('div');
      icon.className = 'empty-icon';
      icon.textContent = '📄';
      const title = document.createElement('div');
      title.className = 'empty-title';
      title.textContent = t('previewUnsupportedTitle', { ext: getExtBadge(file.originalName) });
      const sub = document.createElement('div');
      sub.className = 'empty-sub';
      sub.textContent = (state.info && state.info.isLocalPc)
        ? t('previewUnsupportedPc')
        : t('previewUnsupportedMobile');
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
    if (!window.confirm(t('confirmDeleteFile', { name: file.originalName }))) {
      return;
    }
    try {
      await apiJson('/api/files/' + encodeURIComponent(file.id), { method: 'DELETE' });
      state.files = state.files.filter((f) => f.id !== file.id);
      renderAll();
      showToast(t('toastDeleted', { name: file.originalName }), '');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function deleteText(id) {
    try {
      await apiJson('/api/texts/' + encodeURIComponent(id), { method: 'DELETE' });
      state.texts = state.texts.filter((tItem) => tItem.id !== id);
      renderTexts();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function refreshGeo() {
    if (els.geoStatusText) {
      els.geoStatusText.textContent = t('geoChecking');
    }
    try {
      const geo = await apiJson('/api/geo?refresh=1');
      state.geo = geo;
      if (state.langMode === 'auto') {
        applyLanguage();
      } else {
        renderGeoStatus();
      }
      if (geo.detected) {
        const langLabel = geo.language === 'zh' ? t('langNameZh') : t('langNameEn');
        showToast(t('toastGeoRefreshed', {
          country: geo.countryCode || geo.country || '-',
          langLabel: langLabel
        }), 'success');
      } else {
        showToast(t('toastGeoUnavailable'), '');
      }
    } catch (err) {
      showToast(err.message, 'error');
      renderGeoStatus();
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
    els.langSelect.onchange = () => {
      state.langMode = els.langSelect.value || 'auto';
      localStorage.setItem('landrop_lang_mode', state.langMode);
      applyLanguage();
    };

    els.refreshGeoBtn.onclick = refreshGeo;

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
      const next = window.prompt(t('promptDeviceName'), getEffectiveDeviceName());
      if (next !== null) {
        state.deviceName = next.trim();
        localStorage.setItem('landrop_device_name', state.deviceName);
        renderDeviceName();
      }
    };

    els.mediaInput.onchange = (e) => {
      enqueueFiles(e.target.files);
      e.target.value = '';
    };
    els.fileInput.onchange = (e) => {
      enqueueFiles(e.target.files);
      e.target.value = '';
    };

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
        if (created && created.id && !state.texts.some((tItem) => tItem.id === created.id)) {
          state.texts.unshift(created);
          renderTexts();
        }
        showToast(t('toastTextSynced'), 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    els.ifaceSelect.onchange = () => {
      if (state.info) {
        updateQrTarget(els.ifaceSelect.value, state.info.port);
      }
    };

    els.copyUrlBtn.onclick = () => {
      copyText(els.lanUrlText.textContent).then(
        () => showToast(t('toastLanCopied'), 'success'),
        () => showToast(t('toastLanCopyFail'), 'error')
      );
    };

    if (window.innerWidth < 960) {
      els.qrBody.classList.add('collapsed');
    }
    els.toggleQrMobileBtn.onclick = () => {
      const collapsed = els.qrBody.classList.toggle('collapsed');
      els.toggleQrMobileBtn.textContent = collapsed ? t('expandQr') : t('collapseQr');
    };

    els.openFolderBtn.onclick = async () => {
      try {
        await apiJson('/api/open-folder', { method: 'POST' });
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    els.pickFolderBtn.onclick = async () => {
      try {
        showToast(t('toastPickingFolder'), '');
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
      const next = window.prompt(t('promptSaveDir'), current);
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
        showToast(els.autoDownloadToggle.checked ? t('toastAutoDlOn') : t('toastAutoDlOff'), 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    };

    els.filterTabs.onclick = (e) => {
      const btn = e.target.closest('.tab');
      if (!btn) return;
      els.filterTabs.querySelectorAll('.tab').forEach((tab) => tab.classList.remove('active'));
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
        .then(() => showToast(t('toastDirSynced'), 'success'))
        .catch((err) => showToast(err.message, 'error'));
    };

    els.markAllReadBtn.onclick = () => markRead(null);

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
      showToast(t('toastDirUpdated'), 'success');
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
    applyLanguage();
    bindEvents();
    try {
      await loadInfo();
      await loadFilesAndTexts();
      connectSse();
    } catch (err) {
      showToast(t('toastInitFail', { msg: err.message }), 'error');
      setSseUi('offline');
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
