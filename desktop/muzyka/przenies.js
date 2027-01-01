'use strict';
/* Jednorazowe przejęcie danych z osobnego programu Cała Twoja Muzyka (Music by Paker): biblioteka z okładkami oraz listy,
   ulubione i ustawienia zapisane w pamięci jego okna. Stary program i jego pliki zostają nietknięte. */
const { app, BrowserWindow, session } = require('electron');
const fs = require('fs'), path = require('path'), os = require('os');
const exists = p => { try { fs.lstatSync(p); return true; } catch { return false; } };
async function read(from) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'paker-muzyka-')); let w = null;
  try {
    fs.cpSync(path.join(from, 'Local Storage'), path.join(tmp, 'Local Storage'), { recursive: true, filter: f => path.basename(f) !== 'LOCK' });
    const ses = session.fromPath(tmp); ses.protocol.handle('paker-app', () => new Response('<!doctype html><title>x</title>', { headers: { 'Content-Type': 'text/html' } }));
    w = new BrowserWindow({ show: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    await w.loadURL('paker-app://app/index.html');
    return await Promise.race([w.webContents.executeJavaScript("JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('mu-'))))"), new Promise(ok => setTimeout(ok, 8000, ''))]);
  } finally { if (w && !w.isDestroyed()) w.destroy(); setTimeout(() => fs.rm(tmp, { recursive: true, force: true }, () => {}), 3000).unref(); }
}
async function take(dir) {
  const flag = path.join(dir, 'przeniesione'); if (exists(flag)) return '';
  const from = ['Music by Paker', 'music-by-paker'].map(n => path.join(app.getPath('appData'), n)).find(d => exists(path.join(d, 'Local Storage')));
  if (!from) return '';
  if (exists(path.join(from, 'lockfile')) || exists(path.join(from, 'SingletonLock'))) return ''; // stary program jest otwarty: następnym razem
  const s = await read(from); if (!s) return '';
  if (!exists(path.join(dir, 'library.json')) && exists(path.join(from, 'library.json'))) {
    if (exists(path.join(from, 'covers'))) fs.cpSync(path.join(from, 'covers'), path.join(dir, 'covers'), { recursive: true });
    fs.copyFileSync(path.join(from, 'library.json'), path.join(dir, 'library.json'));
  }
  if (s === '{}') { done(dir); return ''; } return s;
}
/* dopiero gdy okno muzyki odebrało dane */
function done(dir) { try { fs.writeFileSync(path.join(dir, 'przeniesione'), '1'); } catch { /* następnym razem; okno i tak nie przyjmie ich drugi raz */ } }
module.exports = { take, done };
