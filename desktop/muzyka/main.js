'use strict';
/* Muzyka: druga część programu. Własne okno zajmuje miejsce okna z filmami, więc z zewnątrz jest to jeden program.
   Serwisy działają na własnych stronach wewnątrz okna albo – gdy strona wymaga DRM, a program nie ma podpisu VMP – w oknie Edge.
   host: okno z filmami, wspólna blokada reklam i wspólne ustawienia (../main.js). */
const electron = require('electron');
const { app, BrowserWindow, WebContentsView, ipcMain, Menu, Tray, nativeImage, shell, session, protocol, dialog } = electron;
const fs = require('fs'), path = require('path');
const { Readable } = require('stream');
const { spawn } = require('child_process');
const S = require('./security'), L = require('./library'), { guard } = require('./guard'), { Icons } = require('./icons'), old = require('./przenies');
const saveDir = require('./paker-folder')('Całe Twoje Wideo i Muzyka', 'All Your Video and Music'); // Pulpit/Paker/<nazwa>, do zmiany w ustawieniach
protocol.registerSchemesAsPrivileged([{ scheme: 'paker-app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
module.exports = host => {
const DIR = () => path.join(app.getPath('userData'), 'muzyka'), ICON = path.join(__dirname, '..', 'icon.png');
const ORIGIN = 'paker-app://app', APP_URL = ORIGIN + '/index.html', ROOT = path.join(__dirname, 'app');

let win = null, curLang = '', drmReady = false, mini = false, normal = null;
const sites = new Map(); let icons = null, tray = null, quitting = false;
const trusted = e => win && !win.isDestroyed() && e.sender === win.webContents && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.split('#')[0] === APP_URL;
const send = (n, v) => { if (win && !win.isDestroyed()) win.webContents.send(n, v); };
const I = () => require('./app/i18n.js');
const lang = () => curLang || I().pick('', [app.getLocale()]);
const appTitle = () => I().APP_NAMES[lang()] || I().APP_NAMES.en;

/* ---------- pliki programu, utwory i okładki pod jednym adresem ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp' };
const covers = () => path.join(DIR(), 'covers');
function sendFile(file, type, req) {
  let st; try { st = fs.statSync(file); } catch { return new Response(null, { status: 404 }); }
  if (!st.isFile()) return new Response(null, { status: 404 });
  const r = L.range(req.headers.get('range'), st.size);
  if (r === false) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + st.size } });
  const h = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': String(r ? r.end - r.start + 1 : st.size), 'X-Content-Type-Options': 'nosniff' };
  if (r) h['Content-Range'] = `bytes ${r.start}-${r.end}/${st.size}`;
  return new Response(st.size ? Readable.toWeb(fs.createReadStream(file, r || {})) : null, { status: r ? 206 : 200, headers: h });
}
function serve(req) {
  const u = new URL(req.url); if (u.host !== 'app' || req.method !== 'GET') return new Response(null, { status: 404 });
  let m;
  if ((m = /^\/track\/([0-9a-f]{16})$/.exec(u.pathname))) { const t = byId.get(m[1]); return t ? sendFile(t.path, L.mime(t.path), req) : new Response(null, { status: 404 }); }
  if ((m = /^\/icon\/([a-z]+)$/.exec(u.pathname))) { const i = icons.read(m[1]); return i ? new Response(i.body, { headers: { 'Content-Type': i.type, 'X-Content-Type-Options': 'nosniff' } }) : new Response(null, { status: 404 }); }
  if ((m = /^\/cover\/([0-9a-f]{20})$/.exec(u.pathname))) return sendFile(path.join(covers(), m[1]), 'image/jpeg', req);
  if ((m = /^\/([a-z0-9.-]+)$/.exec(u.pathname)) && !m[1].includes('..') && TYPES[path.extname(m[1])]) return sendFile(path.join(ROOT, m[1]), TYPES[path.extname(m[1])], req);
  return new Response(null, { status: 404 });
}

/* ---------- biblioteka ---------- */
let lib = { folders: [], tracks: [] }, byId = new Map(), scanning = null, again = false;
const libFile = () => path.join(DIR(), 'library.json');
const index = () => { byId = new Map(lib.tracks.map(t => [t.id, t])); };
function loadLib() {
  try { const o = JSON.parse(fs.readFileSync(libFile(), 'utf8')); if (Array.isArray(o.folders) && Array.isArray(o.tracks)) lib = { folders: o.folders.filter(f => typeof f === 'string'), tracks: o.tracks }; } catch { /* pierwsze uruchomienie */ }
  index();
}
function saveLib() { try { const f = libFile(); fs.writeFileSync(f + '.tmp', JSON.stringify(lib)); fs.renameSync(f + '.tmp', f); } catch { /* brak zapisu */ } }
const libView = () => ({ folders: lib.folders, tracks: lib.tracks.map(L.pub), scanning: !!scanning });
function rescan() {
  if (scanning) { again = true; return scanning; }
  scanning = (async () => {
    do {
      again = false; const folders = [...lib.folders];
      const tracks = await L.scan(folders, lib.tracks, covers(), (n, all) => send('scan', { n, all }));
      lib.tracks = tracks.filter(t => lib.folders.some(f => t.path.startsWith(f.endsWith(path.sep) ? f : f + path.sep)));
      index(); saveLib();
    } while (again);
  })().catch(() => {}).finally(() => { scanning = null; send('lib', libView()); });
  return scanning;
}

/* ---------- serwisy ---------- */
// Na Windows i macOS serwer licencji wymaga podpisu VMP (plik .sig obok programu). Linux go nie używa.
const signed = () => process.platform === 'linux' || fs.existsSync(process.execPath + '.sig');
const howOpen = id => (S.service(id).drm && !(drmReady && signed()) ? 'browser' : 'app');
function openBrowser(url) {
  const env = process.env, exe = process.platform === 'win32' && [env['PROGRAMFILES(X86)'], env.PROGRAMFILES, env.LOCALAPPDATA].filter(Boolean)
    .map(d => path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(f => fs.existsSync(f));
  if (!exe) { shell.openExternal(url).catch(() => {}); return; }
  try { const c = spawn(exe, ['--app=' + url], { detached: true, stdio: 'ignore' }); c.on('error', () => shell.openExternal(url).catch(() => {})); c.unref(); }
  catch { shell.openExternal(url).catch(() => {}); }
}
const PAUSE = "document.querySelectorAll('audio,video').forEach(m=>{try{m.pause()}catch{}})";
function pauseSites(except) { for (const [id, w] of sites) if (id !== except && !w.webContents.isDestroyed()) for (const f of w.webContents.mainFrame.framesInSubtree) f.executeJavaScript(PAUSE).catch(() => {}); }
const external = url => { shell.openExternal(url).catch(() => {}); };
/* Serwisy są wewnątrz okna programu. Raz otwarty zostaje wczytany, więc muzyka gra dalej po przejściu do innej zakładki. */
let active = '', area = null, full = false;
const site = () => sites.get(active);
function report(more) {
  const v = site(); if (!v || v.webContents.isDestroyed()) return;
  send('svc', { id: active, title: v.webContents.getTitle(), back: v.webContents.navigationHistory.canGoBack(), loading: v.webContents.isLoading(), failed: !!v.failed, ...more });
}
function layout() {
  if (!win || win.isDestroyed()) return;
  for (const [id, v] of sites) {
    const on = id === active && !!area && !v.failed && !mini;
    if (on) { const [width, height] = win.getContentSize(); v.setBounds(full ? { x: 0, y: 0, width, height } : area); }
    if (v.shown !== on) { v.shown = on; v.setVisible(on); }
  }
}
function place(r) {
  const ok = r && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(r[k]) && r[k] >= 0) && r.width > 60 && r.height > 60;
  area = ok ? { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) } : null; layout();
}
function dropSite(id) { const v = sites.get(id); if (!v) return; sites.delete(id); if (active === id) active = ''; if (win && !win.isDestroyed()) win.contentView.removeChildView(v); if (!v.webContents.isDestroyed()) v.webContents.close(); }
function openApp(id) {
  active = id; if (sites.has(id)) { layout(); report(); return; }
  const v = new WebContentsView({ webPreferences: { partition: 'persist:music-' + id, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } }), wc = v.webContents;
  const ses = wc.session, ok = p => p === 'mediaKeySystem' || p === 'fullscreen';
  ses.setPermissionRequestHandler((c, p, cb) => cb(ok(p)));
  ses.setPermissionCheckHandler((c, p) => ok(p));
  wc.setUserAgent(wc.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?video-by-paker\/\S+/i, ''));
  guard(wc, id, external); if (id !== 'ytmusic') host.filter(ses); // YouTube Music ma pełną blokadę, dodaną przy starcie
  wc.on('media-started-playing', () => { if (wc.isCurrentlyAudible() || !wc.isAudioMuted()) { send('pause'); pauseSites(id); } });
  wc.on('before-input-event', (e, k) => {
    const nav = wc.navigationHistory;
    if (k.type === 'keyDown' && k.alt && k.key === 'ArrowLeft' && nav.canGoBack()) { nav.goBack(); e.preventDefault(); }
  });
  wc.on('page-favicon-updated', (e, urls) => icons.fromPage(id, urls));
  for (const n of ['did-stop-loading', 'did-navigate', 'did-navigate-in-page', 'page-title-updated']) wc.on(n, () => { if (active === id) report(); });
  wc.on('did-start-navigation', d => { if (d.isMainFrame && !d.isSameDocument && v.failed) { v.failed = false; } });
  wc.on('did-fail-load', (e, code, desc, url, main) => { if (main && code !== -3) { v.failed = true; layout(); if (active === id) report(); } });
  wc.on('did-finish-load', () => { layout(); if (active === id) report(); });
  wc.on('render-process-gone', () => { v.failed = true; layout(); if (active === id) report(); });
  // film na cały ekran zajmuje całe okno, nie tylko miejsce na serwis
  const fs = on => { full = on; win.setFullScreen(on); layout(); };
  wc.on('enter-html-full-screen', () => fs(true)); wc.on('leave-html-full-screen', () => fs(false));
  v.failed = false; v.shown = false; v.setVisible(false); v.setBackgroundColor('#0b101b');
  sites.set(id, v); win.contentView.addChildView(v); layout();
  wc.loadURL(S.service(id).url).catch(() => {});
}
function nav(a) {
  const v = site(); if (!v) return false; const wc = v.webContents;
  if (a === 'back') { if (!wc.navigationHistory.canGoBack()) return false; wc.navigationHistory.goBack(); }
  else if (a === 'reload') { if (v.failed) wc.loadURL(S.service(active).url).catch(() => {}); else wc.reload(); }
  else if (a === 'browser') { const u = wc.getURL(); openBrowser(S.siteAllowed(u, active) && !S.isLogin(u) ? u : S.service(active).url); }
  return true;
}

/* ---------- ustawienia i zasobnik ---------- */
let conf = { tray: false };
const confFile = () => path.join(DIR(), 'settings.json');
function loadConf() { try { const o = JSON.parse(fs.readFileSync(confFile(), 'utf8')); conf.tray = o.tray === true; } catch { /* domyślne */ } }
const saveConf = () => { try { fs.writeFileSync(confFile(), JSON.stringify(conf)); } catch { /* brak zapisu */ } sendInfo(); };
function setTray(on) { conf.tray = !!on; saveConf(); trayMenu(); }
function setAdblock(on) { host.setAdblock(!!on); sendInfo(); } // jeden przełącznik dla filmów i muzyki
const info = () => ({ version: app.getVersion(), tray: conf.tray, hasTray: !!tray, adblock: host.adblock(), icons: icons.list(), services: Object.fromEntries(Object.keys(S.SERVICES).map(id => [id, howOpen(id)])) });
const sendInfo = () => send('info', info());
function showWin() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function playPause() {
  const loud = [...sites.values()].some(w => !w.webContents.isDestroyed() && w.webContents.isCurrentlyAudible());
  if (loud) pauseSites(); else send('cmd', 'play');
}
function trayMenu() {
  if (!tray) return; const T = I().translator(lang());
  tray.setToolTip(appTitle());
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: T('Odtwórz') + ' / ' + T('Pauza'), click: playPause }, { label: T('Poprzedni'), click: () => send('cmd', 'prev') }, { label: T('Następny'), click: () => send('cmd', 'next') }, { type: 'separator' },
    { label: T('Pokaż program'), click: showWin }, { label: T('Po zamknięciu okna graj dalej w zasobniku'), type: 'checkbox', checked: conf.tray, click: i => setTray(i.checked) }, { type: 'separator' },
    { label: T('Zakończ'), click: () => { quitting = true; app.quit(); } },
  ]));
}
function makeTray() {
  try { tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32, height: 32, quality: 'best' })); tray.on('click', showWin); trayMenu(); }
  catch { tray = null; }
}

/* ---------- okno ---------- */
function setMini(on) {
  if (!win || on === mini) return; mini = on; layout();
  if (on) { normal = win.getNormalBounds(); if (win.isMaximized()) win.unmaximize(); win.setMinimumSize(360, 120); win.setSize(460, 150); win.setAlwaysOnTop(true); }
  else { win.setAlwaysOnTop(false); win.setMinimumSize(640, 520); if (normal) win.setBounds(normal); }
}
function createWindow(what) {
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 640, minHeight: 520, backgroundColor: '#0b101b', title: appTitle(), icon: ICON, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.on('page-title-updated', e => e.preventDefault());
  win.webContents.setWindowOpenHandler(({ url }) => { if (S.httpsUrl(url)) shell.openExternal(url).catch(() => {}); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, u) => { if (u.split('#')[0] !== APP_URL) e.preventDefault(); });
  win.on('close', e => { if (conf.tray && tray && !quitting) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; for (const v of sites.values()) if (!v.webContents.isDestroyed()) v.webContents.close(); sites.clear(); app.quit(); });
  win.loadURL(APP_URL + (what ? '#' + what : ''));
}

/* ---------- przełączanie z filmami ---------- */
let ready = null, shared = { lang: '', theme: '' }, moved = '';
// Nowe okno staje dokładnie tam, gdzie było poprzednie.
function swap(from, to) {
  if (from && !from.isDestroyed()) { if (from.isMaximized()) to.maximize(); else { if (to.isMaximized()) to.unmaximize(); to.setBounds(from.getNormalBounds()); } }
  if (to.isMinimized()) to.restore(); to.show(); to.focus(); if (from && !from.isDestroyed()) from.hide();
}
async function open(what) {
  const v = host.window(); if (!v || quitting) return;
  const id = what === 'mine' || S.service(what) ? what : '';
  if (v.isFullScreen()) v.setFullScreen(false);
  shared = await host.look();
  // drugie kliknięcie w trakcie pierwszego otwierania czeka na to samo przygotowanie, inaczej okno powstaje bez biblioteki i starych list
  try { await (ready = ready || prepare()); } catch (e) { ready = null; throw e; }
  if (quitting || !host.window()) return;
  if (win) { if (id) send('open', id); } else createWindow(id);
  swap(v, win); host.hush();
}
/* Powrót do filmów: własne pliki i pozostałe serwisy grają dalej, a YouTube Music milknie, bo nie gra w tle. */
function video() {
  const v = host.window(); if (!v || !win) return; if (mini) setMini(false);
  const y = sites.get('ytmusic'); if (y && !y.webContents.isDestroyed()) for (const f of y.webContents.mainFrame.framesInSubtree) f.executeJavaScript(PAUSE).catch(() => {});
  swap(win, v);
}
async function prepare() {
  fs.mkdirSync(DIR(), { recursive: true });
  protocol.handle('paker-app', serve);
  const ises = session.fromPartition('icons'); ises.setUserAgent(ises.getUserAgent().replace(/\s?Electron\/\S+/, '').replace(/\s?video-by-paker\/\S+/i, ''));
  icons = new Icons(path.join(DIR(), 'icons'), (u, o) => ises.fetch(u, o), () => sendInfo());
  moved = await old.take(DIR()).catch(() => '');
  loadConf(); makeTray(); loadLib();
  const yt = session.fromPartition('persist:music-ytmusic'); yt.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'skip-ads.js') }); host.fullFilter(yt);
  icons.refresh(); if (lib.folders.length) rescan();
  Promise.resolve().then(() => electron.components?.whenReady?.()).then(() => { drmReady = true; sendInfo(); }).catch(() => { drmReady = false; });
}
  app.on('before-quit', () => { quitting = true; });
  ipcMain.on('razem-shared', e => { e.returnValue = trusted(e) ? JSON.stringify(shared) : '{}'; });
  ipcMain.on('razem-moved', e => { const ok = trusted(e); e.returnValue = ok ? moved : ''; if (ok && moved) { moved = ''; old.done(DIR()); } });
  const handle = (n, fn) => ipcMain.handle(n, (e, ...a) => (trusted(e) ? fn(...a) : null));
  handle('info', info);
  handle('setTray', on => setTray(on)); handle('setAdblock', on => setAdblock(on));
  ipcMain.handle('adblockActive', e => { const w = sites.get('ytmusic'); return !!(host.adblock() && w && !w.webContents.isDestroyed() && e.sender === w.webContents); });
  handle('lyrics', id => { const t = byId.get(id); return t ? L.lyrics(t.path) : null; });
  handle('quality', id => { const t = byId.get(id); return t ? L.quality(t.path) : null; });
  handle('importList', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], defaultPath: app.getPath('music'), filters: [{ name: 'M3U', extensions: ['m3u', 'm3u8'] }] });
    if (r.canceled) return null;
    try {
      const f = r.filePaths[0]; if (fs.statSync(f).size > 20e6) return null;
      const key = p => (process.platform === 'win32' ? p.toLowerCase() : p), by = new Map(lib.tracks.map(t => [key(t.path), t.id])), all = L.readM3u(fs.readFileSync(f), path.dirname(f));
      const ids = [...new Set(all.map(p => by.get(key(p))).filter(Boolean))];
      return { name: path.basename(f, path.extname(f)), ids, missing: all.filter(p => !by.has(key(p))).length };
    } catch { return null; }
  });
  handle('exportList', async (name, ids) => {
    const list = ids.map(i => byId.get(i)).filter(Boolean);
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(saveDir(), name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim().slice(0, 80) + '.m3u8'), filters: [{ name: 'M3U8', extensions: ['m3u8'] }] });
    if (r.canceled || !r.filePath) return false;
    try { fs.writeFileSync(r.filePath, L.writeM3u(list)); return true; } catch { return false; }
  });
  handle('openUrl', u => { if (S.httpsUrl(u)) shell.openExternal(u).catch(() => {}); });
  handle('setLang', l => { if (I().NAMES[l]) { curLang = l; win.setTitle(appTitle()); trayMenu(); } });
  handle('lib', () => libView());
  handle('addFolder', async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'multiSelections'], defaultPath: app.getPath('music') });
    if (r.canceled) return false;
    for (const f of r.filePaths) if (!lib.folders.includes(f)) lib.folders.push(f);
    saveLib(); rescan(); return true;
  });
  handle('removeFolder', i => { if (Number.isInteger(i) && i >= 0 && i < lib.folders.length) { lib.folders.splice(i, 1); saveLib(); rescan(); } });
  handle('rescan', () => { rescan(); });
  handle('reveal', id => { const t = byId.get(id); if (t) shell.showItemInFolder(t.path); });
  handle('openService', (id, how) => { const s = S.service(id); if (!s) return ''; const h = ['app', 'browser'].includes(how) ? how : howOpen(id); if (h === 'app') openApp(id); else openBrowser(s.url); return h; });
  handle('svcPlace', r => place(r)); handle('svcNav', a => nav(a));
  handle('clearService', async id => { if (!S.service(id)) return false; dropSite(id); await session.fromPartition('persist:music-' + id).clearStorageData(); return true; });
  handle('playing', () => pauseSites());
  handle('mini', on => setMini(on)); handle('video', () => video());
return { open, hush: () => { send('pause'); pauseSites(); }, window: () => win, front: () => !!win && !win.isDestroyed() && win.isVisible(), show: showWin, quit: () => { quitting = true; if (win && !win.isDestroyed()) win.destroy(); } };
};
