const { contextBridge, ipcRenderer } = require('electron');

// The only things the game can ask from the desktop: its save file, mod files and closing the app.
contextBridge.exposeInMainWorld('soulstaleNative', {
  load: () => ipcRenderer.sendSync('save:load'),
  save: (text) => ipcRenderer.send('save:write', text),
  quit: () => ipcRenderer.send('app:quit'),
  mods: {
    list: () => ipcRenderer.invoke('mods:list'),
    read: (folder, file) => ipcRenderer.invoke('mods:read', folder, file),
    openFolder: () => ipcRenderer.send('mods:openFolder'),
  },
});
