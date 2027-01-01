// Bridge exposed only in the trusted top-level application page; offline page can retry.
const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) {
  const here = new URL(location.href);
  if (here.origin === 'https://pakersoft.com' && ['/wideo/', '/wideo/index.html'].includes(here.pathname)) {
    let callback = null, pending = null;
    ipcRenderer.on('auth', (_event, q) => { if (typeof q !== 'string') return; if (callback) callback(q); else pending = q; });
    contextBridge.exposeInMainWorld('paker', {
      openExternal: url => ipcRenderer.invoke('open-external', String(url)),
      openInBrave: url => ipcRenderer.invoke('open-brave', String(url)),
      showYouTube: (id, box) => ipcRenderer.invoke('youtube-show', String(id), box ? { x: +box.x, y: +box.y, width: +box.width, height: +box.height } : null),
      openMusic: what => ipcRenderer.invoke('open-music', String(what || '')),
      hideYouTube: () => ipcRenderer.invoke('youtube-hide'),
      openSite: (url,id) => ipcRenderer.invoke('open-site', String(url),String(id)),
      ...(process.platform === 'win32' ? { openLocal: () => ipcRenderer.invoke('open-local') } : {}),
      setConsent: m => ipcRenderer.invoke('set-consent', String(m)),
      getAdblock: () => ipcRenderer.invoke('get-adblock'),
      setAdblock: on => ipcRenderer.invoke('set-adblock', !!on),
      postForm: (url, body) => ipcRenderer.invoke('post-form', String(url), String(body)),
      retry: () => ipcRenderer.invoke('retry'),
      onAuth: cb => { if (typeof cb !== 'function') return; callback = cb; if (pending) { const q = pending; pending = null; callback(q); } },
    });
  } else if (here.protocol === 'file:' && here.pathname.endsWith('/offline.html')) contextBridge.exposeInMainWorld('paker', { retry: () => ipcRenderer.invoke('retry'), openOnline: () => ipcRenderer.invoke('open-online-external'), ...(process.platform === 'win32' ? { openLocal: () => ipcRenderer.invoke('open-local') } : {}) });
}
