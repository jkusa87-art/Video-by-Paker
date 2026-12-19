// Wideo by Paker – program na Windows i Linuksa. Okno wczytuje wersję z jkusa87-art.github.io/wideo/
// (jedno źródło dla strony, Windows i Androida). Logowanie Google odbywa się w przeglądarce systemowej,
// a token wraca do programu adresem paker-video://auth?…
const electron = require('electron');
const { app, BrowserWindow, shell, Menu, ipcMain, session } = electron;
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const BASE = 'https://jkusa87-art.github.io/wideo/';
const SCHEME = 'paker-video';
let win = null, pending = null;

const TITLES = { pl: 'Wideo by Paker', en: 'Video by Paker', de: 'Video by Paker', fr: 'Vidéo by Paker', es: 'Vídeo by Paker', it: 'Video by Paker', pt: 'Vídeo by Paker', nl: 'Video by Paker', cs: 'Video by Paker', sk: 'Video by Paker', uk: 'Відео by Paker', ru: 'Видео by Paker', tr: 'Video by Paker', zh: '视频 by Paker' };
const title = () => TITLES[(app.getLocale() || 'en').slice(0, 2)] || TITLES.en;
const OK_EXT = /^(https?:|mailto:)/i;

function authFrom(argv) {
  const u = (argv || []).find((a) => typeof a === 'string' && a.toLowerCase().startsWith(SCHEME + '://'));
  if (!u) return null;
  try { const p = new URL(u); return p.hostname === 'auth' ? p.search.slice(1) : null; } catch { return null; }
}
function deliver(q) {
  if (!q) return;
  if (!win) { pending = q; return; }
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  const run = () => win.webContents.executeJavaScript('window.PakerVideoAuth && window.PakerVideoAuth(' + JSON.stringify(q) + ')').catch(() => {});
  if (win.webContents.isLoading()) win.webContents.once('did-finish-load', run); else run();
}

// Blokada reklam: silnik filtrów (listy EasyList/uBlock/AdGuard, w tym reguły kosmetyczne i skrypty dla YouTube).
// Listy pobiera i odświeża sam silnik; ostatnia wersja jest zapisana w folderze danych programu, więc działa też bez sieci.
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } }
function writeSettings(o) { try { fs.writeFileSync(settingsFile(), JSON.stringify(o)); } catch { /* brak zapisu */ } }
async function startAdBlock() {
  if (readSettings().adblock === false) return; // wyłączone w ustawieniach
  try {
    const { ElectronBlocker } = require('@ghostery/adblocker-electron');
    const file = path.join(app.getPath('userData'), 'adblock-engine.bin');
    // Te same listy, z których korzystają uBlock Origin i Brave; „quick-fixes” to najświeższe poprawki na reklamy YouTube.
    const U = 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/';
    const LISTS = [U + 'filters/filters.txt', U + 'filters/quick-fixes.txt', U + 'filters/unbreak.txt', U + 'filters/badware.txt', U + 'thirdparties/easylist.txt'];
    let blocker = null;
    try { // zapisany silnik używamy do 12 godzin, potem listy pobierają się na nowo
      const st = fs.statSync(file);
      if (Date.now() - st.mtimeMs < 12 * 3600e3) blocker = ElectronBlocker.deserialize(fs.readFileSync(file));
    } catch { /* brak zapisu */ }
    if (!blocker) {
      try {
        blocker = await ElectronBlocker.fromLists(fetch, LISTS);
        try { fs.writeFileSync(file, blocker.serialize()); } catch { /* brak zapisu */ }
      } catch {
        try { blocker = ElectronBlocker.deserialize(fs.readFileSync(file)); } catch { /* brak zapisu */ }
        if (!blocker) blocker = await ElectronBlocker.fromPrebuiltAdsOnly(fetch);
      }
    }
    blocker.enableBlockingInSession(session.defaultSession);
  } catch (e) { /* program działa też bez blokady */ }
}

// Serwisy w osobnych oknach programu: każdy ma własną, zapamiętaną sesję (logowanie), a okno nie ma mostu do programu.
const SITE_HOSTS = ['twitch.tv', 'vimeo.com', 'dailymotion.com', 'sepiasearch.org', 'archive.org', 'tvp.pl', 'cda.pl', 'player.pl', 'netflix.com', 'hbomax.com', 'disneyplus.com', 'primevideo.com'];
const siteWins = new Map();
function siteAllowed(u) {
  try { const p = new URL(u); return p.protocol === 'https:' && SITE_HOSTS.some((h) => p.hostname === h || p.hostname.endsWith('.' + h)); } catch { return false; }
}
function openSite(url, id) {
  if (!siteAllowed(url) || !/^[a-z]{2,20}$/.test(id)) return;
  const old = siteWins.get(id);
  if (old && !old.isDestroyed()) { if (old.isMinimized()) old.restore(); old.focus(); return; }
  const w = new BrowserWindow({
    width: 1200, height: 760, minWidth: 600, minHeight: 420, backgroundColor: '#0f1420', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { partition: 'persist:site-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.webContents.setUserAgent(w.webContents.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?video-by-paker\/\S+/i, ''));
  w.webContents.setWindowOpenHandler(({ url: u }) => (/^https:/i.test(u) ? { action: 'allow' } : { action: 'deny' }));
  w.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.alt && input.key === 'ArrowLeft' && w.webContents.navigationHistory.canGoBack()) { w.webContents.navigationHistory.goBack(); e.preventDefault(); }
  });
  w.on('closed', () => siteWins.delete(id));
  siteWins.set(id, w);
  w.loadURL(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 640, minHeight: 480, backgroundColor: '#0f1420', title: title(),
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle(title()); });
  win.loadURL(BASE);
  // tylko strona programu i odtwarzacz YouTube (w ramce); reszta otwiera się w przeglądarce systemowej
  win.webContents.setWindowOpenHandler(({ url }) => { if (OK_EXT.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith(BASE) || url.startsWith('file:')) return;
    e.preventDefault(); if (OK_EXT.test(url)) shell.openExternal(url);
  });
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, 'offline.html'), { query: { lang: app.getLocale() } });
  });
  win.webContents.on('did-finish-load', () => { if (pending) { const q = pending; pending = null; deliver(q); } });
}

Menu.setApplicationMenu(null);
if (process.defaultApp) app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient(SCHEME);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  pending = authFrom(process.argv);
  app.on('second-instance', (e, argv) => { const q = authFrom(argv); if (q) deliver(q); else if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('open-url', (e, url) => { e.preventDefault(); deliver(authFrom([url])); });
  ipcMain.handle('open-external', (e, url) => { if (typeof url === 'string' && OK_EXT.test(url)) shell.openExternal(url); });
  ipcMain.handle('open-brave', (e, url) => {
    if (typeof url !== 'string' || !url.startsWith(BASE)) return;
    const env = process.env;
    const cands = process.platform === 'win32'
      ? [env.LOCALAPPDATA, env.PROGRAMFILES, env['PROGRAMFILES(X86)']].filter(Boolean).map((d) => path.join(d, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'))
      : process.platform === 'darwin' ? ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser']
        : ['/usr/bin/brave-browser', '/usr/bin/brave', '/snap/bin/brave', '/opt/brave.com/brave/brave-browser'];
    const exe = cands.find((c) => { try { return fs.existsSync(c); } catch { return false; } });
    if (!exe) { shell.openExternal(url); return; }
    try { const c = spawn(exe, [url], { detached: true, stdio: 'ignore' }); c.on('error', () => shell.openExternal(url)); c.unref(); } catch { shell.openExternal(url); }
  });
  ipcMain.handle('open-site', (e, url, id) => { if (typeof url === 'string' && typeof id === 'string') openSite(url, id); });
  ipcMain.handle('get-adblock', () => readSettings().adblock !== false);
  ipcMain.handle('set-adblock', (e, on) => { const o = readSettings(); o.adblock = !!on; writeSettings(o); });
  ipcMain.handle('retry', () => { if (win) win.loadURL(BASE); });
  app.whenReady().then(async () => {
    // Widevine (DRM dla Netflixa, HBO Max itd. w oknach serwisów): moduł pobiera się przy pierwszym uruchomieniu (Electron od castlabs)
    const widevine = electron.components && electron.components.whenReady ? electron.components.whenReady().catch(() => {}) : null;
    await Promise.race([startAdBlock(), new Promise((r) => setTimeout(r, 6000))]);
    if (widevine) await Promise.race([widevine, new Promise((r) => setTimeout(r, 15000))]);
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
