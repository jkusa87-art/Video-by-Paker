// Wideo by Paker – program na Windows i Linuksa. Okno wczytuje wersję z jkusa87-art.github.io/wideo/
// (jedno źródło dla strony, Windows i Androida). Logowanie Google odbywa się w przeglądarce systemowej,
// a token wraca do programu adresem paker-video://auth?…
const electron = require('electron');
const { app, BrowserWindow, shell, Menu, ipcMain, session } = electron;
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const S = require('./security');
const { pathToFileURL } = require('url');
const BASE = S.BASE;
const SCHEME = 'paker-video';
const OFFLINE = pathToFileURL(path.join(__dirname, 'offline.html')).href;
let win = null, attempt = null, pending = null;
const offline = u => typeof u === 'string' && u.split('?')[0] === OFFLINE;
const trusted = e => win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && S.mainPage(e.senderFrame.url);
const retryTrusted = e => trusted(e) || (win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && offline(e.senderFrame.url));

const TITLES = { pl: 'Wideo by Paker', en: 'Video by Paker', de: 'Video by Paker', fr: 'Vidéo by Paker', es: 'Vídeo by Paker', it: 'Video by Paker', pt: 'Vídeo by Paker', nl: 'Video by Paker', cs: 'Video by Paker', sk: 'Video by Paker', uk: 'Відео by Paker', ru: 'Видео by Paker', tr: 'Video by Paker', zh: '视频 by Paker' };
const title = () => TITLES[(app.getLocale() || 'en').slice(0, 2)] || TITLES.en;
function external(value) {
  const u = S.httpsUrl(value); if (!u) return false;
  if (u.origin === 'https://accounts.google.com' && u.pathname === '/o/oauth2/v2/auth') {
    const next = S.authStart(value); if (!next) return false;
    attempt = next; pending = null;
  }
  shell.openExternal(u.href).catch(() => { if (attempt && S.authStart(value)?.state === attempt.state) attempt = null; });
  return true;
}
function authFrom(argv) {
  const url = (argv || []).find(a => typeof a === 'string' && a.startsWith(SCHEME + '://'));
  const q = S.authCallback(url, attempt);
  if (!q) return null;
  attempt = null; // consume before delivery; duplicate/unsolicited callbacks cannot sign in
  return q;
}
function deliver(q) {
  if (!q || !win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  if (!S.mainPage(win.webContents.getURL()) || win.webContents.isLoading()) { pending = {q, at:Date.now()}; return; }
  win.webContents.send('auth', q);
}

// Blokada reklam: silnik filtrów (listy EasyList/uBlock/AdGuard, w tym reguły kosmetyczne i skrypty dla YouTube).
// Listy pobiera i odświeża sam silnik; ostatnia wersja jest zapisana w folderze danych programu, więc działa też bez sieci.
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() { try { return JSON.parse(fs.readFileSync(settingsFile(), 'utf8')); } catch { return {}; } }
function writeSettings(o) { try { fs.writeFileSync(settingsFile(), JSON.stringify(o)); } catch { /* brak zapisu */ } }
let engine;
const filtered = new WeakSet();
function filterSite(ses) {
  if (!engine || filtered.has(ses)) return;
  // Ghostery rejestruje globalne IPC tylko raz w sesji domyslnej.
  const urls = { urls: ['<all_urls>'] };
  ses.webRequest.onBeforeRequest(urls, (d, cb) => engine.onBeforeRequest(d, cb));
  ses.webRequest.onHeadersReceived(urls, (d, cb) => engine.onHeadersReceived(d, cb));
  filtered.add(ses);
}
async function startAdBlock() {
  if (readSettings().adblock === false) return; // wyłączone w ustawieniach
  try {
    const primary = session.defaultSession;
    const skipFile = path.join(__dirname, 'skip-ads.js');
    if (primary.registerPreloadScript) {
      primary.registerPreloadScript({ type: 'frame', filePath: skipFile });
    } else {
      primary.setPreloads([...primary.getPreloads(), skipFile]);
    }
    const { ElectronBlocker } = require('@ghostery/adblocker-electron');
    const file = path.join(app.getPath('userData'), 'adblock-engine-v2.bin');
    // AdGuard Base includes EasyList. Fall back to EasyList if unavailable.
    const U = 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/';
    const base = 'https://filters.adtidy.org/extension/ublock/filters/2.txt';
    async function fetchList(url) {
      if (url !== base) return fetch(url, { signal: AbortSignal.timeout(20000) });
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
        if (response.ok) {
          const body = await response.text();
          if (body.length > 100000 && body.slice(0, 1000).includes('AdGuard Base')) return new Response(body);
        }
      } catch { /* use fallback */ }
      return fetch(U + 'thirdparties/easylist.txt', { signal: AbortSignal.timeout(15000) });
    }
    const LISTS = [U + 'filters/filters.txt', U + 'filters/quick-fixes.txt', U + 'filters/unbreak.txt', U + 'filters/badware.txt', base];
    let blocker = null;
    const previous = path.join(app.getPath('userData'), 'adblock-engine.bin');
    try { // zapisany silnik używamy do 12 godzin, potem listy pobierają się na nowo
      const st = fs.statSync(file);
      if (Date.now() - st.mtimeMs < 12 * 3600e3) blocker = ElectronBlocker.deserialize(fs.readFileSync(file));
    } catch { /* brak zapisu */ }
    if (!blocker) {
      try {
        blocker = await ElectronBlocker.fromLists(fetchList, LISTS);
        try { fs.writeFileSync(file, blocker.serialize()); } catch { /* brak zapisu */ }
      } catch {
        try { blocker = ElectronBlocker.deserialize(fs.readFileSync(file)); } catch { /* brak zapisu */ }
        if (!blocker) {
          try { blocker = ElectronBlocker.deserialize(fs.readFileSync(previous)); }
          catch { blocker = await ElectronBlocker.fromPrebuiltAdsOnly(fetch); }
        }
      }
    }
    engine = blocker;
    for (const w of siteWins.values()) {
      if (!w.isDestroyed()) filterSite(w.webContents.session);
    }
    if (primary.registerPreloadScript) blocker.enableBlockingInSession(primary);
    else filterSite(primary);
  } catch (e) { console.warn('Adblock:', e.message); }
}

// Serwisy w osobnych oknach programu: każdy ma własną, zapamiętaną sesję (logowanie), a okno nie ma mostu do programu.
const siteWins = new Map();
function openSite(url, id) {
  if (!S.siteAllowed(url, id)) return;
  const old = siteWins.get(id);
  if (old && !old.isDestroyed()) { if (old.isMinimized()) old.restore(); old.focus(); return; }
  const w = new BrowserWindow({
    width: 1200, height: 760, minWidth: 600, minHeight: 420, backgroundColor: '#0f1420', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { partition: 'persist:site-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  w.webContents.setUserAgent(w.webContents.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?video-by-paker\/\S+/i, ''));
  w.webContents.setWindowOpenHandler(({ url: u }) => {
    if (S.siteAllowed(u, id)) { w.loadURL(u).catch(() => {}); }
    else if (S.httpsUrl(u)) shell.openExternal(u).catch(() => {});
    return { action: 'deny' };
  });
  const blockOther = (e, u) => { if (!S.siteAllowed(u, id)) e.preventDefault(); };
  w.webContents.on('will-navigate', blockOther);
  w.webContents.on('will-redirect', (e, u, _inPlace, isMainFrame) => { if (isMainFrame) blockOther(e, u); });
  const ses = w.webContents.session;
  ses.setPermissionRequestHandler((wc, permission, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  w.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.alt && input.key === 'ArrowLeft' && w.webContents.navigationHistory.canGoBack()) { w.webContents.navigationHistory.goBack(); e.preventDefault(); }
  });
  w.on('closed', () => siteWins.delete(id));
  siteWins.set(id, w);
  filterSite(w.webContents.session);
  w.loadURL(url).catch(() => {});
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 640, minHeight: 480, backgroundColor: '#0f1420', title: title(),
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.on('page-title-updated', (e) => { e.preventDefault(); win.setTitle(title()); });
  win.loadURL(BASE).catch(() => {});
  // tylko strona programu i odtwarzacz YouTube (w ramce); reszta otwiera się w przeglądarce systemowej
  win.webContents.setWindowOpenHandler(({ url }) => { if (S.mainPage(win.webContents.getURL())) external(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (S.mainPage(url)) return;
    e.preventDefault();
  });
  win.webContents.on('will-redirect', (e, url, _inPlace, isMainFrame) => { if (isMainFrame && !S.mainPage(url)) e.preventDefault(); });
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (isMain && code !== -3 && S.mainPage(url)) win.loadFile(path.join(__dirname, 'offline.html'), { query: { lang: app.getLocale() } }).catch(() => {});
  });
  win.webContents.on('did-finish-load', () => {
    if (pending && S.mainPage(win.webContents.getURL())) { const p = pending; pending = null; if (Date.now() - p.at <= S.TTL) deliver(p.q); }
  });
  win.on('closed', () => { win = null; attempt = null; pending = null; });
}

function startLocalPlayer(args = []) {
  if (process.platform !== 'win32') return false;
  const exe = path.join(path.dirname(process.execPath), 'player', 'PakerPlayer.exe');
  if (!fs.existsSync(exe)) return false;
  const paths = args.filter(a => typeof a === 'string' && path.isAbsolute(a) && !a.startsWith('--') && fs.existsSync(a));
  try {
    const child = spawn(exe, paths, {detached: true, stdio: 'ignore', windowsHide: true});
    child.on('error', () => { if (!win) createWindow(); });
    child.unref();
    return true;
  } catch { return false; }
}
const localLaunch = argv => process.platform === 'win32' && !argv.includes('--online') && !argv.some(a => a.startsWith(SCHEME + '://'));
Menu.setApplicationMenu(null);
if (process.defaultApp) app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient(SCHEME);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // A cold-start callback has no live authorization attempt and is ignored.
  app.on('second-instance', (e, argv) => { const q = authFrom(argv); if (q) deliver(q); else if (localLaunch(argv) && startLocalPlayer(argv.slice(1))) return; else if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('open-url', (e, url) => { e.preventDefault(); deliver(authFrom([url])); });
  ipcMain.handle('open-external', (e, url) => trusted(e) && external(url));
  ipcMain.handle('open-brave', (e, url) => {
    if (!trusted(e) || !S.mainPage(url)) return;
    const env = process.env;
    const cands = process.platform === 'win32'
      ? [env.LOCALAPPDATA, env.PROGRAMFILES, env['PROGRAMFILES(X86)']].filter(Boolean).map((d) => path.join(d, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'))
      : process.platform === 'darwin' ? ['/Applications/Brave Browser.app/Contents/MacOS/Brave Browser']
        : ['/usr/bin/brave-browser', '/usr/bin/brave', '/snap/bin/brave', '/opt/brave.com/brave/brave-browser'];
    const exe = cands.find((c) => { try { return fs.existsSync(c); } catch { return false; } });
    if (!exe) { shell.openExternal(url); return; }
    try { const c = spawn(exe, [url], { detached: true, stdio: 'ignore' }); c.on('error', () => shell.openExternal(url)); c.unref(); } catch { shell.openExternal(url); }
  });
  ipcMain.handle('open-site', (e, url, id) => { if (trusted(e) && typeof url === 'string' && typeof id === 'string') openSite(url, id); });
  ipcMain.handle('get-adblock', e => trusted(e) && readSettings().adblock !== false);
  ipcMain.handle('set-adblock', (e, on) => { if (!trusted(e) || typeof on !== 'boolean') return; const o = readSettings(); o.adblock = !!on; writeSettings(o); });
  ipcMain.handle('retry', e => { if (retryTrusted(e)) win.loadURL(BASE).catch(() => {}); });
  app.whenReady().then(async () => {
    if (localLaunch(process.argv) && startLocalPlayer(process.argv.slice(1))) { app.quit(); return; }
    if (process.platform === 'win32') Menu.setApplicationMenu(Menu.buildFromTemplate([{label: app.getLocale().startsWith('pl') ? 'Multimedia' : 'Media',submenu:[{label: app.getLocale().startsWith('pl') ? 'Odtwarzacz lokalny' : 'Local player',click:()=>startLocalPlayer()},{role:'quit'}]}]));
    // Widevine (DRM dla Netflixa, HBO Max itd. w oknach serwisów): moduł pobiera się przy pierwszym uruchomieniu (Electron od castlabs)
    const widevine = electron.components && electron.components.whenReady ? electron.components.whenReady().catch(() => {}) : null;
    await Promise.race([startAdBlock(), new Promise((r) => setTimeout(r, 6000))]);
    if (widevine) await Promise.race([widevine, new Promise((r) => setTimeout(r, 15000))]);
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(!!win && wc === win.webContents && S.mainPage(wc.getURL()) && permission === 'clipboard-sanitized-write'));
    session.defaultSession.setPermissionCheckHandler((wc, permission) => !!win && wc === win.webContents && S.mainPage(wc.getURL()) && permission === 'clipboard-sanitized-write');
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
