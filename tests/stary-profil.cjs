// Udaje dane osobnego programu Cała Twoja Muzyka: electron tests/stary-profil.cjs <folder danych> <folder z muzyką>
const { app, BrowserWindow, protocol } = require('electron'), fs = require('fs'), path = require('path');
const { createHash } = require('crypto'), [dir, music] = process.argv.slice(-2);
fs.mkdirSync(dir, { recursive: true }); app.setPath('userData', dir);
protocol.registerSchemesAsPrivileged([{ scheme: 'paker-app', privileges: { standard: true, secure: true } }]);
app.whenReady().then(async () => {
  protocol.handle('paker-app', () => new Response('<title>x</title>', { headers: { 'Content-Type': 'text/html' } }));
  const ids = fs.readdirSync(music).sort().map(f => createHash('sha1').update(path.join(music, f)).digest('hex').slice(0, 16));
  const w = new BrowserWindow({ show: false }); await w.loadURL('paker-app://app/index.html');
  await w.webContents.executeJavaScript(`localStorage.setItem('mu-lists',${JSON.stringify(JSON.stringify([{ id: 'l1', name: 'Stara lista', ids }]))});localStorage.setItem('mu-fav',${JSON.stringify(JSON.stringify([ids[0]]))});1`);
  fs.writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ folders: [music], tracks: [] }));
  await w.webContents.session.flushStorageData(); setTimeout(() => app.quit(), 1500);
});
