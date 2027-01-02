// Całe Twoje Wideo i Muzyka by Paker – program na Windows i Linuksa. Okno wczytuje wersję z jkusa87-art.github.io/wideo/
// (jedno źródło dla strony, Windows i Androida). Logowanie Google odbywa się w przeglądarce systemowej,
// a token wraca do programu adresem paker-video://auth?…
const electron = require('electron');
require('./menu-pol.js'); // Wklej pod prawym przyciskiem
const { app, BrowserWindow, WebContentsView, shell, Menu, ipcMain, session } = electron;
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const S = require('./security');
const { pathToFileURL } = require('url');
const BASE = S.BASE;
const SCHEME = 'paker-video';
const OFFLINE = pathToFileURL(path.join(__dirname, 'offline.html')).href;
// Na laptopach z ekranem dotykowym YouTube pokazywał odtwarzacz dla telefonów (bez suwaka głośności, z listą zamiast ikon).
if (process.platform === 'win32') app.commandLine.appendSwitch('touch-events', 'disabled');
let win = null, attempt = null, pending = null, shuttingDown = false;
function startupNote(message) { try { fs.appendFileSync(path.join(app.getPath('userData'), 'startup.log'), String(message) + '\n'); } catch { /* diagnostic only */ } }
process.on('uncaughtExceptionMonitor', err => startupNote('uncaught: ' + String(err?.stack || err?.name || 'Error').replace(/https?:\/\/[^\s)]+/g, '[url]').slice(0, 4000)));
const offline = u => typeof u === 'string' && u.split('?')[0] === OFFLINE;
const trusted = e => !shuttingDown && win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && S.mainPage(e.senderFrame.url);
const retryTrusted = e => trusted(e) || (!shuttingDown && win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && offline(e.senderFrame.url));

const TITLES = {"pl": "Całe Twoje Wideo i Muzyka by Paker", "en": "All Your Video and Music by Paker", "de": "Ihre ganzen Videos und Musik by Paker", "fr": "Toutes vos vidéos et votre musique by Paker", "es": "Todos tus vídeos y música by Paker", "it": "Tutti i tuoi video e musica by Paker", "pt": "Todos os seus vídeos e música by Paker", "nl": "Al uw video’s en muziek by Paker", "cs": "Všechna vaše videa a hudba by Paker", "sk": "Všetky vaše videá a hudba by Paker", "uk": "Усі ваші відео та музика by Paker", "ru": "Все ваши видео и музыка by Paker", "tr": "Tüm Videolarınız ve Müziğiniz by Paker", "zh": "您的全部视频和音乐 by Paker"};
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
  if (shuttingDown || !q || !win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  const m = music.window(); if (music.front()) m.hide();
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
let filterRefreshAbort = null;
let adblockEnabled = true;
const filtered = new WeakSet();
function filterSite(ses) {
  if (filtered.has(ses)) return;
  const urls = { urls: ['<all_urls>'] };
  ses.webRequest.onBeforeRequest(urls, (d, cb) => {
    if (!adblockEnabled || !engine) return cb({cancel:false});
    return engine.onBeforeRequest(d, cb);
  });
  ses.webRequest.onHeadersReceived(urls, (d, cb) => {
    if (!adblockEnabled || !engine) return cb({responseHeaders:d.responseHeaders});
    return engine.onHeadersReceived(d, cb);
  });
  filtered.add(ses);
}
// Druga sesja z pełną blokadą (YouTube Music). Silnik jest jeden, a jego wspólne uchwyty IPC rejestruje już sesja główna.
const fullSessions = new Set();
function fullFilter(ses, on) {
  const same = ipcMain.handle, off = ipcMain.removeHandler;
  ipcMain.handle = () => {}; ipcMain.removeHandler = () => {};
  try { if (on) engine.enableBlockingInSession(ses); else engine.disableBlockingInSession(ses); } finally { ipcMain.handle = same; ipcMain.removeHandler = off; }
}
function syncFull() { for (const ses of fullSessions) if (engine && adblockEnabled !== engine.isBlockingEnabled(ses)) fullFilter(ses, adblockEnabled); }
function syncAdblock() {
  if (!engine) return;
  const primary = session.defaultSession;
  // Only the primary session uses Ghostery's cosmetic IPC; secondary isolated
  // sessions use network filtering to avoid duplicate global IPC handlers.
  if (primary.registerPreloadScript) {
    if (adblockEnabled && !engine.isBlockingEnabled(primary)) engine.enableBlockingInSession(primary);
    else if (!adblockEnabled && engine.isBlockingEnabled(primary)) engine.disableBlockingInSession(primary);
  } else filterSite(primary);
  for (const w of siteWins.values()) if (!w.isDestroyed()) filterSite(w.webContents.session);
  syncFull();
}
function setAdblockState(on) {
  adblockEnabled = !!on;
  const o = readSettings(); o.adblock = adblockEnabled; writeSettings(o);
  syncAdblock();
  return adblockEnabled;
}
function installAdblock(next) {
  const primary = session.defaultSession;
  if (engine && engine !== next) for (const ses of fullSessions) if (engine.isBlockingEnabled(ses)) fullFilter(ses, false);
  if (engine && engine !== next && engine.isBlockingEnabled(primary)) engine.disableBlockingInSession(primary);
  engine = next;
  syncAdblock();
}
async function startAdBlock() {
  adblockEnabled = readSettings().adblock !== false;
  try {
    const primary = session.defaultSession;
    const skipFile = path.join(__dirname, 'skip-ads.js');
    if (primary.registerPreloadScript) primary.registerPreloadScript({ type: 'frame', filePath: skipFile });
    else primary.setPreloads([...primary.getPreloads(), skipFile]);
    const { ElectronBlocker } = require('@ghostery/adblocker-electron');
    const file = path.join(app.getPath('userData'), 'adblock-engine-v2.bin');
    let cached = false, fresh = false;
    try {
      const st = fs.statSync(file);
      installAdblock(ElectronBlocker.deserialize(fs.readFileSync(file)));
      cached = true; fresh = Date.now() - st.mtimeMs < 12 * 3600e3;
    } catch { /* start with locally packaged rules */ }
    if (!cached) installAdblock(ElectronBlocker.parse(fs.readFileSync(path.join(__dirname,'adblock-baseline.txt'),'utf8')));
    if (fresh) return;
    const U = 'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/';
    const base = 'https://filters.adtidy.org/extension/ublock/filters/2.txt';
    const easylist = 'https://easylist.to/easylist/easylist.txt';
    const easyprivacy = 'https://easylist.to/easylist/easyprivacy.txt';
    // Keep filter downloads separate from authenticated media sessions. The
    // Chromium network stack avoids the Node/Undici TLS parser assertion seen
    // in the Windows installed-hub lifecycle test.
    const filterSession = session.fromPartition('filter-list-downloads');
    const controller = new AbortController();
    filterRefreshAbort = controller;
    async function checkedFetch(url) {
      const response = await filterSession.fetch(url, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
        credentials: 'omit', cache: 'no-store', redirect: 'follow',
        bypassCustomProtocolHandlers: true
      });
      if (!response.ok) throw new Error('Filter list HTTP ' + response.status);
      const body = await response.text();
      if (body.length < 1000 || body.length > 20000000 || /^\s*</.test(body)) throw new Error('Invalid filter list');
      return new Response(body);
    }
    async function fetchList(url) {
      if (url !== base) return checkedFetch(url);
      try { return await checkedFetch(base); } catch (error) { if (controller.signal.aborted) throw error; return checkedFetch(easylist); }
    }
    try {
      const next = await ElectronBlocker.fromLists(fetchList,[U+'filters/filters.txt',U+'filters/quick-fixes.txt',U+'filters/unbreak.txt',U+'filters/badware.txt',base,easyprivacy]);
      if (shuttingDown) return;
      installAdblock(next);
      try { fs.writeFileSync(file, next.serialize()); } catch { /* cache unavailable */ }
    } catch (e) { if (!controller.signal.aborted) console.warn('Adblock refresh failed; retaining local/cached rules:', e.message); }
    finally { if (filterRefreshAbort === controller) filterRefreshAbort = null; }
  } catch (e) { console.warn('Adblock:', e.message); }
}

// Serwisy w osobnych oknach programu: każdy ma własną, zapamiętaną sesję (logowanie), a okno nie ma mostu do programu.
const siteWins = new Map();
// Serwisy z DRM: na Windows i macOS serwer licencji wymaga podpisu VMP (plik .sig obok programu).
// Bez podpisu film otwiera się w oknie Edge (tryb aplikacji), gdzie DRM działa zawsze.
const vmpSigned = () => process.platform === 'linux' || fs.existsSync(process.execPath + '.sig');
function openDrmBrowser(url) {
  const env = process.env, exe = process.platform === 'win32' && [env['PROGRAMFILES(X86)'], env.PROGRAMFILES, env.LOCALAPPDATA].filter(Boolean)
    .map(d => path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(f => fs.existsSync(f));
  const fallback = () => shell.openExternal(url).catch(() => {});
  if (!exe) { fallback(); return; }
  try { const c = spawn(exe, ['--app=' + url], { detached: true, stdio: 'ignore' }); c.on('error', fallback); c.unref(); } catch { fallback(); }
}
// okna o plikach cookie w serwisach: domyślnie odrzucane są zbędne, akceptowanie tylko po wybraniu w ustawieniach
const consentMode = () => { const m = readSettings().consent; return ['reject', 'accept', 'ask'].includes(m) ? m : 'reject'; };
function openSite(url, id) {
  if (shuttingDown || !S.siteAllowed(url, id)) return;
  if (S.needsDrm(id) && !vmpSigned()) { openDrmBrowser(S.httpsUrl(url).href); return; }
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
  // mediaKeySystem: odtwarzanie treści chronionych; pozostałe uprawnienia są odrzucane.
  const sitePermission = p => p === 'fullscreen' || (p === 'mediaKeySystem' && S.needsDrm(id));
  ses.setPermissionRequestHandler((wc, permission, cb) => cb(sitePermission(permission)));
  ses.setPermissionCheckHandler((wc, permission) => sitePermission(permission));
  w.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.alt && input.key === 'ArrowLeft' && w.webContents.navigationHistory.canGoBack()) { w.webContents.navigationHistory.goBack(); e.preventDefault(); }
  });
  w.on('closed', () => siteWins.delete(id));
  w.webContents.on('will-prevent-unload', e => e.preventDefault()); // strona grająca film nie może zatrzymać zamykania okna
  siteWins.set(id, w);
  w.webContents.on('dom-ready', () => {
    const mode = consentMode(); if (mode === 'ask' || !S.siteAllowed(w.webContents.getURL(), id)) return;
    w.webContents.executeJavaScript(fs.readFileSync(path.join(__dirname, 'consent.js'), 'utf8').replace('__MODE__', mode)).catch(() => {});
  });
  filterSite(w.webContents.session);
  w.loadURL(url).catch(() => {});
}

// Film, którego autor nie pozwala osadzać w innych programach: zwykła strona YouTube w miejscu odtwarzacza.
// Widok nie ma mostu do programu, ma własną sesję i strona pokazuje się w nim bez żadnych zmian (także bez blokady reklam).
let yt = null; // { view, id, full }
function hideYouTube() {
  const y = yt; yt = null; if (!y) return;
  try { if (y.full && win && !win.isDestroyed()) win.setFullScreen(false); } catch { /* okno zamykane */ }
  try { if (win && !win.isDestroyed()) win.contentView.removeChildView(y.view); } catch { /* okno zamykane */ }
  try { if (!y.view.webContents.isDestroyed()) y.view.webContents.close({ waitForBeforeUnload: false }); } catch { /* już zamknięty */ }
}
function fitYouTube() {
  if (!yt || !win || win.isDestroyed()) return;
  const c = win.getContentBounds();
  if (yt.full) { yt.view.setBounds({ x: 0, y: 0, width: c.width, height: c.height }); yt.view.setVisible(true); return; }
  const b = yt.box; if (!b) { yt.view.setVisible(false); return; }
  const z = win.webContents.getZoomFactor(), n = v => Math.round(v * z);
  yt.view.setBounds({ x: n(b.x), y: n(b.y), width: Math.min(n(b.width), c.width), height: Math.min(n(b.height), c.height) }); yt.view.setVisible(true);
}
function showYouTube(id, box) {
  if (shuttingDown || !win || win.isDestroyed() || !S.videoId(id)) return;
  if (box && !['x', 'y', 'width', 'height'].every(k => Number.isFinite(box[k]) && box[k] >= 0 && box[k] < 20000)) return;
  if (!yt || yt.id !== id) {
    hideYouTube();
    const view = new WebContentsView({ webPreferences: { partition: 'persist:site-youtube', contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required' } });
    const wc = view.webContents, mine = { view, id, full: false, box }; yt = mine;
    view.setBackgroundColor('#0f0f0f');
    wc.setUserAgent(wc.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?video-by-paker\/\S+/i, ''));
    wc.setWindowOpenHandler(({ url }) => { if (S.httpsUrl(url)) external(url); return { action: 'deny' }; });
    const stay = (e, u) => { if (!S.siteAllowed(u, 'youtube')) { e.preventDefault(); if (S.httpsUrl(u)) external(u); } };
    wc.on('will-navigate', stay);
    wc.on('will-redirect', (e, u, _inPlace, isMain) => { if (isMain && !S.siteAllowed(u, 'youtube')) e.preventDefault(); });
    wc.on('will-prevent-unload', e => e.preventDefault());
    wc.session.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'fullscreen'));
    wc.session.setPermissionCheckHandler((_wc, permission) => permission === 'fullscreen');
    wc.on('enter-html-full-screen', () => { if (yt !== mine) return; mine.full = true; win.setFullScreen(true); if (process.platform === 'win32') win.setMenuBarVisibility(false); fitYouTube(); });
    wc.on('leave-html-full-screen', () => { if (yt !== mine) return; mine.full = false; win.setFullScreen(false); if (process.platform === 'win32') win.setMenuBarVisibility(true); fitYouTube(); });
    wc.on('audio-state-changed', e => { if (e.audible && yt === mine && win?.isVisible()) music.hush(); });
    win.contentView.addChildView(view);
    wc.loadURL('https://www.youtube.com/watch?v=' + id).catch(() => {});
  }
  yt.box = box; fitYouTube();
}

// Muzyka: druga część programu (muzyka/main.js) we własnym oknie, które zajmuje miejsce okna z filmami.
const music = require('./muzyka/main.js')({
  // film na zwykłej stronie YouTube (showYouTube) nie słucha strony programu, więc milknie tutaj
  hush: () => { if (yt && !yt.view.webContents.isDestroyed()) yt.view.webContents.executeJavaScript("document.querySelectorAll('video').forEach(v=>v.pause())").catch(() => {}); },
  window: () => (!shuttingDown && win && !win.isDestroyed() ? win : null),
  filter: ses => filterSite(ses), fullFilter: ses => { fullSessions.add(ses); syncFull(); },
  adblock: () => adblockEnabled, setAdblock: on => setAdblockState(on),
  look: async () => {
    try { const o = await win.webContents.executeJavaScript("({lang:document.documentElement.lang,theme:localStorage.getItem('paker-theme')||''})"); return { lang: /^[a-z]{2}$/.test(o.lang) ? o.lang : '', theme: ['light', 'dark', 'system'].includes(o.theme) ? o.theme : '' }; }
    catch { return { lang: '', theme: '' }; }
  },
});

// Closing the main online window ends all owned service windows and their
// playback. Minimization is intentionally left to the operating system.
function closeOnlineWindows() {
  music.quit();
  hideYouTube();
  for (const w of [...siteWins.values()]) if (!w.isDestroyed()) w.destroy();
  siteWins.clear();
}

function createWindow() {
  startupNote('creating online window');
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 640, minHeight: 480, backgroundColor: '#0f1420', title: title(),
    icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: process.platform !== 'win32', show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const mainWindow = win;
  const contents = mainWindow.webContents;
  let closing = false;
  const alive = () => !closing && !mainWindow.isDestroyed() && !contents.isDestroyed();
  mainWindow.on('page-title-updated', (e) => { e.preventDefault(); if (alive()) mainWindow.setTitle(title()); });
  // Na pełnym ekranie zostaje sam film, bez paska menu.
  mainWindow.on('enter-html-full-screen', () => { if (alive() && process.platform === 'win32') mainWindow.setMenuBarVisibility(false); });
  mainWindow.on('leave-html-full-screen', () => { if (alive() && process.platform === 'win32') mainWindow.setMenuBarVisibility(true); });
  mainWindow.on('resize', () => fitYouTube());
  // film zaczyna grać: własna muzyka i serwisy muzyczne milkną, tak jak na Androidzie
  contents.on('audio-state-changed', e => { if (e.audible && alive() && mainWindow.isVisible()) music.hush(); });
  contents.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument) hideYouTube(); });
  win.show();
  startupNote('online window shown');
  // Install handlers before starting navigation. A rejected redirect/load must never leave a blank window.
  let loadEpoch = 0, hubTimer = null;
  function showOffline(reason, epoch = loadEpoch) {
    if (!alive() || epoch !== loadEpoch) return;
    loadEpoch++; clearTimeout(hubTimer);
    startupNote('online fallback: ' + reason);
    contents.stop();
    mainWindow.loadFile(path.join(__dirname, 'offline.html'), { query: { lang: app.getLocale() } }).catch(() => {});
  }
  function openHub() {
    if (!alive()) return;
    const epoch = ++loadEpoch; clearTimeout(hubTimer);
    hubTimer = setTimeout(() => showOffline('timeout', epoch), 20000);
    mainWindow.loadURL(BASE).catch(() => showOffline('navigation-rejected', epoch));
  }
  // tylko strona programu i odtwarzacz YouTube (w ramce); reszta otwiera się w przeglądarce systemowej
  // kafelek na końcu filmu w odtwarzaczu YouTube: film zostaje w programie, na zewnątrz idzie tylko to, czego strona nie pokaże
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!alive() || !S.mainPage(contents.getURL())) return { action: 'deny' };
    if (S.siteAllowed(url, 'youtube') || S.httpsUrl(url)?.hostname === 'youtu.be') contents.executeJavaScript(`!!(window.ytLink&&window.ytLink(${JSON.stringify(url)}))`, true).then(done => { if (!done) external(url); }, () => external(url));
    else external(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (S.mainPage(url)) return;
    e.preventDefault();
  });
  win.webContents.on('will-redirect', (e, url, _inPlace, isMainFrame) => { if (isMainFrame && !S.mainPage(url)) { e.preventDefault(); showOffline('unexpected-redirect'); } });
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (alive() && isMain && code !== -3 && S.mainPage(url)) showOffline('load-failed');
  });
  win.webContents.on('did-finish-load', async () => {
    if (!alive() || !S.mainPage(contents.getURL())) return;
    const epoch = loadEpoch;
    try {
      const rendered = await contents.executeJavaScript("Boolean(document.querySelector('#app #sf') && document.querySelector('#nav') && document.querySelector('#main'))");
      if (!alive() || epoch !== loadEpoch) return;
      if (!rendered) { showOffline('hub-not-rendered', epoch); return; }
      clearTimeout(hubTimer); startupNote('online hub DOM verified');
      if (pending) { const p = pending; pending = null; if (Date.now() - p.at <= S.TTL) deliver(p.q); }
    } catch { showOffline('renderer-check-failed', epoch); }
  });
  win.webContents.on('render-process-gone', () => showOffline('renderer-stopped'));
  mainWindow.on('paker-retry-online', openHub);
  openHub();
  mainWindow.on('close', event => {
    // No editable documents here: a page must not veto an explicit close.
    // Avoid synchronous storage flush and nested native window destruction
    // inside the Windows close callback; Chromium persists session data itself.
    if (!closing) {
      closing = true;
      clearTimeout(hubTimer);
      shuttingDown = true;
      filterRefreshAbort?.abort();
      startupNote('main window close requested');
      setImmediate(() => closeOnlineWindows());
    }
  });
  mainWindow.webContents.on('will-prevent-unload', event => {
    if (closing) event.preventDefault();
  });
  mainWindow.on('closed', () => {
    win = null; attempt = null; pending = null;
    startupNote('main window closed');
    setImmediate(() => {
      closeOnlineWindows();
      const deadline = setTimeout(() => { startupNote('shutdown deadline'); app.exit(0); }, 5000);
      app.once('quit', () => clearTimeout(deadline));
      app.quit();
    });
  });
}

function startLocalPlayer(args = []) {
  if (process.platform !== 'win32') return false;
  const exe = path.join(path.dirname(process.execPath), 'player', 'PakerPlayer.exe');
  if (!fs.existsSync(exe)) return false;
  const paths = args.filter(a => typeof a === 'string' && path.isAbsolute(a) && !a.startsWith('--') && fs.existsSync(a));
  try {
    const child = spawn(exe, ['--local', ...paths], {cwd: path.dirname(exe), detached: true, stdio: 'ignore', windowsHide: false});
    child.on('error', () => { if (!win) createWindow(); });
    child.unref();
    return true;
  } catch { return false; }
}
const localLaunch = argv => process.platform === 'win32' && !argv.includes('--online') && !argv.some(a => a.startsWith(SCHEME + '://')) && (argv.includes('--local') || argv.slice(1).some(a => typeof a === 'string' && path.isAbsolute(a) && fs.existsSync(a)));
Menu.setApplicationMenu(null);
if (process.defaultApp) app.setAsDefaultProtocolClient(SCHEME, process.execPath, [path.resolve(process.argv[1])]);
else app.setAsDefaultProtocolClient(SCHEME);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  // A cold-start callback has no live authorization attempt and is ignored.
  app.on('second-instance', (e, argv) => { const q = authFrom(argv); if (q) deliver(q); else if (localLaunch(argv) && startLocalPlayer(argv.slice(1))) return; else if (!shuttingDown && music.window() && !win?.isVisible()) music.show(); else if (!shuttingDown && win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); } });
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
  ipcMain.handle('youtube-show', (e, id, box) => { if (trusted(e) && (box === null || typeof box === 'object')) showYouTube(id, box); });
  ipcMain.handle('youtube-hide', e => { if (trusted(e)) hideYouTube(); });
  ipcMain.handle('open-site', (e, url, id) => { if (trusted(e) && typeof url === 'string' && typeof id === 'string') openSite(url, id); });
  ipcMain.handle('open-music', (e, what) => { if (trusted(e)) return music.open(typeof what === 'string' ? what : ''); });
  ipcMain.handle('open-local', e => (trusted(e) || retryTrusted(e)) && startLocalPlayer());
  ipcMain.handle('set-consent', (e, m) => { if (!trusted(e) || !['reject', 'accept', 'ask'].includes(m)) return false; const o = readSettings(); o.consent = m; writeSettings(o); return true; });
  ipcMain.handle('get-adblock', e => trusted(e) && adblockEnabled);
  ipcMain.handle('adblock-active', e => { try { const u=new URL(e.senderFrame.url); return adblockEnabled && !!win && e.sender===win.webContents && u.protocol==='https:' && /^(www\.)?youtube(-nocookie)?\.com$/.test(u.hostname) && u.pathname.startsWith('/embed/'); } catch { return false; } });
  ipcMain.handle('set-adblock', (e, on) => { if (!trusted(e) || typeof on !== 'boolean') return; return setAdblockState(on); });
  // Logowanie kodem Google (urządzenie) i odświeżanie sesji; strona sama nie może wysłać tych próśb przez CORS.
  ipcMain.handle('post-form', async (e, url, body) => {
    if (!trusted(e) || !S.googleForm(url, body)) return { status: 0, text: '' };
    try {
      const r = await session.defaultSession.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, credentials: 'omit', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(30000), bypassCustomProtocolHandlers: true });
      return { status: r.status, text: (await r.text()).slice(0, 20000) };
    } catch { return { status: 0, text: '' }; }
  });
  ipcMain.handle('retry', e => { if (retryTrusted(e)) win.emit('paker-retry-online'); });
  ipcMain.handle('open-online-external', e => { if (retryTrusted(e)) return external(BASE); return false; });
  app.whenReady().then(async () => {
    try { fs.writeFileSync(path.join(app.getPath('userData'), 'startup.log'), 'start\n'); } catch { /* diagnostic only */ }
    if (localLaunch(process.argv) && startLocalPlayer(process.argv.slice(1))) { app.quit(); return; }
    const pl=app.getLocale().startsWith('pl');
    const menuItems=[{label:pl?'Blokuj reklamy':'Block ads',type:'checkbox',checked:readSettings().adblock!==false,click:item=>setAdblockState(item.checked)},{role:'quit'}];
    if(process.platform==='win32') menuItems.unshift({label:pl?'Odtwarzacz lokalny':'Local player',click:()=>startLocalPlayer()});
    Menu.setApplicationMenu(Menu.buildFromTemplate([{label:pl?'Multimedia':'Media',submenu:menuItems}]));
    startupNote('ready');
    // Baseline/cached filters install synchronously before the first navigation;
    // fetching updates must never delay the application window.
    const refresh = startAdBlock();
    refresh.catch(() => startupNote('adblock refresh failed'));
    // Pełny ekran prosi osadzony odtwarzacz YouTube, więc wystarczy, że prośba wychodzi z naszej strony w głównym oknie.
    const mainPermission = (wc, permission) => !shuttingDown && !!win && !win.isDestroyed() && !!wc && !wc.isDestroyed() && wc === win.webContents && S.mainPage(wc.getURL()) && S.mainPermission(permission);
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(mainPermission(wc, permission)));
    session.defaultSession.setPermissionCheckHandler((wc, permission) => mainPermission(wc, permission));
    createWindow();
    // Widevine provisioning runs independently; an unavailable component must
    // not prevent YouTube or other services from opening the main window.
    Promise.resolve().then(() => electron.components?.whenReady?.()).catch(() => startupNote('DRM component unavailable'));
  }).catch(err => {
    startupNote('startup error: ' + (err?.name || 'Error'));
    console.error('Video startup failed:', err);
    try { electron.dialog.showErrorBox(title(), app.getLocale().startsWith('pl') ? 'Nie udało się uruchomić okna online. Spróbuj ponownie.' : 'The online window could not start. Please retry.'); } catch { /* no UI */ }
    app.quit();
  });
  app.on('window-all-closed', () => setImmediate(() => app.quit()));
}
