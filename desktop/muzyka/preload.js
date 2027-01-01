const { contextBridge, ipcRenderer } = require('electron');
const call = (n, ...a) => ipcRenderer.invoke(n, ...a);
contextBridge.exposeInMainWorld('paker', {
  openUrl: u => call('openUrl', String(u)), setLang: l => call('setLang', String(l)), info: () => call('info'),
  lib: () => call('lib'), addFolder: () => call('addFolder'), removeFolder: i => call('removeFolder', +i), rescan: () => call('rescan'), reveal: id => call('reveal', String(id)),
  openService: (id, how) => call('openService', String(id), String(how || '')), svcPlace: r => call('svcPlace', r && { x: +r.x, y: +r.y, width: +r.width, height: +r.height }), svcNav: a => call('svcNav', String(a)), clearService: id => call('clearService', String(id)),
  playing: () => call('playing'), video: () => call('video'), mini: on => call('mini', !!on),
  lyrics: id => call('lyrics', String(id)), quality: id => call('quality', String(id)), importList: () => call('importList'), exportList: (name, ids) => call('exportList', String(name), [].concat(ids).map(String)), setTray: on => call('setTray', !!on), setAdblock: on => call('setAdblock', !!on),
  on: (name, cb) => { if (['lib', 'scan', 'pause', 'cmd', 'info', 'svc', 'open'].includes(name)) ipcRenderer.on(name, (e, v) => cb(v)); },
});
contextBridge.exposeInMainWorld('pakerFolder', (a) => ipcRenderer.invoke('paker-folder', a));
// wspólny język i wygląd z filmami oraz dane z osobnego programu Cała Twoja Muzyka (razem.js)
contextBridge.exposeInMainWorld('pakerRazem', { shared: () => ipcRenderer.sendSync('razem-shared'), moved: () => ipcRenderer.sendSync('razem-moved') });
