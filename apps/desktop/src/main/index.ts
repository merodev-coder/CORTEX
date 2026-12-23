import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import { join } from 'node:path';

const backendOrigin = 'http://127.0.0.1:4317';

function registerBackendHandlers(): void {
  ipcMain.handle('app:open-project', async () => {
    await shell.openExternal('https://github.com/merodev-coder/CORTEX');
  });
  ipcMain.handle('backend:health', async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
      const response = await fetch(`${backendOrigin}/health`, { signal: controller.signal });
      if (!response.ok) return { status: 'offline' as const };
      const payload: unknown = await response.json();
      return { status: 'online' as const, payload };
    } catch {
      return { status: 'offline' as const };
    } finally {
      clearTimeout(timeout);
    }
  });
}

async function createWindow(): Promise<void> {
  const window = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 900,
    minHeight: 640,
    title: 'CORTEX',
    backgroundColor: '#10091d',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    const allowed = process.env.ELECTRON_RENDERER_URL;
    if (allowed && !url.startsWith(allowed)) event.preventDefault();
    if (!allowed && !url.startsWith('file://')) event.preventDefault();
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    await window.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    await window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(async () => {
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': ["default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http://127.0.0.1:4317; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"]
      },
    });
  });
  registerBackendHandlers();
  await createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
