const { contextBridge, ipcRenderer } = require('electron');

// The only thing the game can ask from the desktop: its save file and closing the app.
contextBridge.exposeInMainWorld('soulstaleNative', {
  load: () => ipcRenderer.sendSync('save:load'),
  save: (text) => ipcRenderer.send('save:write', text),
  quit: () => ipcRenderer.send('app:quit'),
});
