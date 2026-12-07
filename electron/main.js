'use strict';

const path = require('path');
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  nativeImage,
  dialog,
  shell,
  clipboard,
  Notification
} = require('electron');

const { createLanDropServer } = require('./server');

const isSmokeTest = process.argv.includes('--smoke-test');

let mainWindow = null;
let tray = null;
let lanServer = null;
let isQuitting = false;
let shownTrayHint = false;

if (!isSmokeTest) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  }
}

app.on('second-instance', () => {
  showMainWindow();
});

function getAssetPath(fileName) {
  return path.join(__dirname, '..', 'assets', fileName);
}

function showMainWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function getTrayMenu() {
  const lanUrl = lanServer ? lanServer.getRecommendedUrl() : '';
  return Menu.buildFromTemplate([
    {
      label: '显示主窗口 (Show LAN Drop)',
      click: () => showMainWindow()
    },
    {
      label: '打开接收文件夹 (Open Folder)',
      click: () => {
        if (lanServer) {
          shell.openPath(lanServer.getSaveDir());
        }
      }
    },
    {
      label: lanUrl ? `复制扫码地址: ${lanUrl}` : '复制手机扫码地址',
      enabled: Boolean(lanUrl),
      click: () => {
        if (lanUrl) {
          clipboard.writeText(lanUrl);
        }
      }
    },
    { type: 'separator' },
    {
      label: '退出 LAN Drop (Quit)',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
}

function createTray() {
  if (tray) return;
  const iconImg = nativeImage.createFromPath(getAssetPath('icon.png'));
  tray = new Tray(iconImg.resize({ width: 16, height: 16 }));
  tray.setToolTip('LAN Drop · 局域网快传');
  tray.setContextMenu(getTrayMenu());
  tray.on('click', () => {
    if (mainWindow && mainWindow.isVisible() && !mainWindow.isMinimized()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });
  tray.on('double-click', () => showMainWindow());
}

function createWindow() {
  const iconPath = getAssetPath('icon.png');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 420,
    minHeight: 600,
    title: 'LAN Drop · 局域网快传',
    icon: iconPath,
    show: !isSmokeTest,
    backgroundColor: '#f3f6fb',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  Menu.setApplicationMenu(null);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && !isSmokeTest && tray) {
      event.preventDefault();
      mainWindow.hide();
      if (!shownTrayHint && Notification.isSupported()) {
        shownTrayHint = true;
        new Notification({
          title: 'LAN Drop 仍在后台运行',
          body: '手机可随时扫码传输文件；右键系统托盘图标可完全退出。',
          icon: iconPath
        }).show();
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const localUrl = `http://127.0.0.1:${lanServer.getActualPort()}`;
  mainWindow.loadURL(localUrl);
}

async function runSmokeTest() {
  mainWindow.webContents.once('did-finish-load', async () => {
    try {
      // Poll up to 5s for async /api/info + QR image load
      const result = await mainWindow.webContents.executeJavaScript(`
        new Promise((resolve) => {
          const deadline = Date.now() + 5000;
          function check() {
            const urlEl = document.getElementById('lanUrlText');
            const qrImg = document.getElementById('qrImage');
            const urlText = urlEl ? urlEl.textContent.trim() : '';
            const qrSrc = qrImg ? (qrImg.getAttribute('src') || '') : '';
            if (urlText.startsWith('http://') && qrSrc.includes('/api/qrcode?text=') && qrImg.complete && qrImg.naturalWidth > 0) {
              resolve({ ok: true, urlText, qrSrc, naturalWidth: qrImg.naturalWidth });
              return;
            }
            if (Date.now() >= deadline) {
              resolve({ ok: false, urlText, qrSrc, complete: qrImg && qrImg.complete, naturalWidth: qrImg ? qrImg.naturalWidth : 0 });
              return;
            }
            setTimeout(check, 100);
          }
          check();
        })
      `);

      console.log('SMOKE_TEST_RESULT:', JSON.stringify(result));
      if (!result || !result.ok) {
        process.exitCode = 1;
      }
    } catch (err) {
      console.error('SMOKE_TEST_ERROR:', err);
      process.exitCode = 1;
    } finally {
      isQuitting = true;
      if (lanServer) lanServer.stop();
      app.quit();
    }
  });
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.landrop.desktop');
  }

  const rootDir = path.resolve(__dirname, '..');
  const baseDir = isSmokeTest
    ? require('fs').mkdtempSync(path.join(require('os').tmpdir(), 'landrop-electron-smoke-'))
    : (app.isPackaged ? app.getPath('userData') : rootDir);

  const defaultSaveDir = isSmokeTest
    ? path.join(baseDir, 'received_files')
    : (app.isPackaged
      ? path.join(app.getPath('downloads'), 'LAN Drop')
      : path.join(rootDir, 'received_files'));

  const webDir = path.join(rootDir, 'web');

  lanServer = createLanDropServer({
    baseDir: baseDir,
    webDir: webDir,
    defaultSaveDir: defaultSaveDir,
    port: isSmokeTest ? 0 : undefined,
    strictPort: isSmokeTest,
    nativeHandlers: {
      openFolder: async (dirPath) => {
        await shell.openPath(dirPath);
      },
      revealFile: async (filePath) => {
        shell.showItemInFolder(filePath);
      },
      pickFolder: async (currentPath) => {
        const res = await dialog.showOpenDialog(mainWindow || undefined, {
          title: '选择文件接收保存目录 / Select Receive Folder',
          defaultPath: currentPath,
          properties: ['openDirectory', 'createDirectory']
        });
        if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
          return '';
        }
        return res.filePaths[0];
      },
      onFileAdded: (entry) => {
        if (isSmokeTest || !mainWindow) return;
        if (tray) {
          tray.setContextMenu(getTrayMenu());
        }
        if (!mainWindow.isVisible() || mainWindow.isMinimized() || !mainWindow.isFocused()) {
          if (Notification.isSupported()) {
            const n = new Notification({
              title: 'LAN Drop 收到新文件',
              body: `${entry.device}: ${entry.originalName}`,
              icon: getAssetPath('icon.png')
            });
            n.on('click', () => showMainWindow());
            n.show();
          }
        }
      }
    }
  });

  await lanServer.start();

  if (!isSmokeTest) {
    createTray();
  }
  createWindow();

  if (isSmokeTest) {
    runSmokeTest();
  }
}).catch((err) => {
  console.error('Failed to start LAN Drop Electron app:', err);
  if (!isSmokeTest) {
    dialog.showErrorBox('LAN Drop 启动失败', String(err && err.stack ? err.stack : err));
  }
  process.exit(1);
});

app.on('before-quit', () => {
  isQuitting = true;
  if (lanServer) {
    lanServer.stop();
  }
});

app.on('window-all-closed', () => {
  if (isQuitting || isSmokeTest || !tray) {
    app.quit();
  }
});
