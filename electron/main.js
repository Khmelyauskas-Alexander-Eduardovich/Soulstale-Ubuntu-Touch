const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

const SAVE_FILE = () => path.join(app.getPath('userData'), 'save.json');

// ---- save file (the game reads it once at start and writes it after every change)

ipcMain.on('save:load', (event) => {
  try {
    event.returnValue = fs.readFileSync(SAVE_FILE(), 'utf8');
  } catch (e) {
    event.returnValue = null; // no save yet
  }
});

ipcMain.on('save:write', (event, text) => {
  if (typeof text !== 'string') return;
  try {
    // Write to a temp file first so a crash cannot leave a half-written save.
    const tmp = `${SAVE_FILE()}.tmp`;
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, SAVE_FILE());
  } catch (e) {
    console.error('Could not save:', e);
  }
});

ipcMain.on('app:quit', () => app.quit());

// ---- window

function createWindow() {
  const win = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 640,
    minHeight: 480,
    backgroundColor: '#000000',
    title: 'Soulstale',
    icon: path.join(__dirname, '..', 'build', 'icon.png'), // ignored when the file does not exist
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  win.setAspectRatio(4 / 3);
  win.loadFile(path.join(__dirname, '..', 'index.html'));

  // F11 toggles fullscreen.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => app.quit());
