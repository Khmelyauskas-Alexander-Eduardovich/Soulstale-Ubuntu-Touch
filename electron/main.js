const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

const { createSaveFile } = require('./savefile');

// Signs the save so the game can tell when someone edited it by hand (see savefile.js).
const SAVE_SECRET = '4915441da6f5ffbf9905358d425905b51ddbaf1528195473';

let saveFile = null;
const getSaveFile = () => {
  if (!saveFile) saveFile = createSaveFile(app.getPath('userData'), SAVE_SECRET);
  return saveFile;
};

// ---- save file (the game reads it once at start and writes it after every change)

ipcMain.on('save:load', (event) => {
  try {
    event.returnValue = getSaveFile().load();
  } catch (e) {
    event.returnValue = { text: null, status: 'new' };
  }
});

ipcMain.on('save:write', (event, text) => {
  if (typeof text !== 'string') return;
  try {
    getSaveFile().write(text);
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
