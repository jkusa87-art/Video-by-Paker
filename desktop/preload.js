// Most strona → program: tylko otwieranie linków w przeglądarce systemowej i ponowne wczytanie.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('paker', {
  openExternal: (url) => ipcRenderer.invoke('open-external', String(url)),
  retry: () => ipcRenderer.invoke('retry'),
});
