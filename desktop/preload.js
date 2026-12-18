// Most strona → program: tylko otwieranie linków w przeglądarce systemowej i ponowne wczytanie.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('paker', {
  openExternal: (url) => ipcRenderer.invoke('open-external', String(url)),
  openInBrave: (url) => ipcRenderer.invoke('open-brave', String(url)),
  openSite: (url, id) => ipcRenderer.invoke('open-site', String(url), String(id)),
  getAdblock: () => ipcRenderer.invoke('get-adblock'),
  setAdblock: (on) => ipcRenderer.invoke('set-adblock', !!on),
  retry: () => ipcRenderer.invoke('retry'),
});
