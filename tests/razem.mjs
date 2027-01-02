// Filmy i muzyka w jednym programie na komputerze, na lokalnym serwerze zamiast internetu:
// node tests/razem.mjs <electron albo zbudowany program> <folder strony pakersoft.com> [folder programu, gdy to sam electron] (xvfb na Linuksie)
import { _electron } from 'playwright-core'; import { execFileSync } from 'child_process'; import https from 'https'; import fs from 'fs'; import os from 'os'; import path from 'path';
const [exe, web, dir] = process.argv.slice(2), d = fs.mkdtempSync(path.join(os.tmpdir(), 'razem-')), w = ms => new Promise(r => setTimeout(r, ms));
const music = path.join(d, 'muzyka'); fs.mkdirSync(music);
for (const [i, n] of ['a', 'b'].entries()) execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=frequency=${300 + i * 200}:duration=60`, '-metadata', `title=Utwor ${n}`, '-metadata', 'artist=Test', path.join(music, n + '.mp3')]);
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=test', '-keyout', d + '/k', '-out', d + '/c'], { stdio: 'ignore' });
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.json': 'application/json' };
const srv = https.createServer({ key: fs.readFileSync(d + '/k'), cert: fs.readFileSync(d + '/c') }, (q, r) => {
  const host = q.headers.host, p = new URL(q.url, 'https://x').pathname; r.setHeader('Access-Control-Allow-Origin', '*');
  if (host === 'pakersoft.com') {
    if (p === '/wideo/config.js') { r.setHeader('Content-Type', 'text/javascript'); return r.end('window.PAKER_VIDEO_CONFIG={API_KEY:"",CLIENT_ID:""};'); }
    const f = path.join(path.resolve(web), p.endsWith('/') ? p + 'index.html' : p); if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', TYPE[path.extname(f)] || 'application/octet-stream'); return r.end(fs.readFileSync(f));
  }
  if (!/youtube|soundcloud/.test(host)) { r.statusCode = 404; return r.end(); }
  r.setHeader('Content-Type', 'text/html'); r.end(`<title>${host}</title><body><h1>${host}</h1><a id="nast" target="_blank" href="https://www.youtube.com/watch?v=abcdefghi01&feature=emb_rel_end">następny</a>`);
});
await new Promise(r => srv.listen(0, '127.0.0.1', r)); fs.mkdirSync('shots', { recursive: true });
const env = { ...process.env, XDG_CONFIG_HOME: d + '/conf' }, el = dir ? exe : process.env.ELECTRON, full = !!el, conf = process.platform === 'win32' ? process.env.APPDATA : d + '/conf';
if (full) execFileSync(path.resolve(el), ['--no-sandbox', path.resolve('tests/stary-profil.cjs'), path.join(conf, 'music-by-paker'), music], { env, stdio: 'ignore', timeout: 60000 });
if (process.env.ELECTRON && !dir) process.on('exit', () => fs.rmSync(path.join(conf, 'music-by-paker'), { recursive: true, force: true }));
const start = () => _electron.launch({ executablePath: path.resolve(exe), env, args: [...(dir ? [path.resolve(dir)] : []), '--online', '--no-sandbox', '--user-data-dir=' + path.join(d, 'u'), `--host-resolver-rules=MAP * 127.0.0.1:${srv.address().port}, EXCLUDE 127.0.0.1`, '--ignore-certificate-errors', '--no-proxy-server', '--lang=pl'] });
let bad = 0; const ok = (n, v, x) => { console.log((v ? 'OK   ' : 'BLAD ') + n + (v || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!v) bad++; };
let app = await start(); const find = async h => { for (let i = 0; i < 60; i++) { const x = app.context().pages().find(y => y.url().includes(h)); if (x) return x; await w(250); } return null; };
const wins = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map(x => ({ u: x.webContents.getURL().split('/')[0], v: x.isVisible(), b: x.getBounds(), t: x.getTitle() })));
const shown = async () => (await wins()).filter(x => x.v);
const v = await find('pakersoft.com/wideo'); await v.waitForSelector('#nav'); await w(1500); if (await v.locator('#fGo').count()) { await w(1500); await v.click('#fGo'); }
ok('tytuł okna', (await wins())[0].t === 'Całe Twoje Wideo i Muzyka by Paker', await wins()); ok('zakładka Muzyka', await v.locator('.nmz').isVisible());
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 40, y: 30, width: 1100, height: 700 })); await w(500); await v.screenshot({ path: 'shots/filmy.png' });
// kafelek na końcu filmu w ramce YouTube: program pyta stronę, a nie otwiera przeglądarki
await v.evaluate(() => { window.__org = window.ytLink; window.__l = []; window.ytLink = u => { __l.push(u); return true; }; const i = document.createElement('iframe'); i.id = 'proba'; i.src = 'https://www.youtube.com/embed/x'; i.style.cssText = 'position:fixed;inset:0;z-index:99999;width:600px;height:300px;background:#fff'; document.body.append(i); });
await v.frameLocator('#proba').locator('#nast').click(); await w(800);
ok('film z kafelka zostaje w programie', await v.evaluate(() => typeof __org === 'function' && __l.length === 1 && __l[0].includes('v=abcdefghi01')), await v.evaluate(() => __l)); await v.evaluate(() => { document.querySelector('#proba').remove(); window.ytLink = __org; });
await v.evaluate(() => localStorage.setItem('paker-theme', 'dark')); await v.dblclick('.nmz'); // podwójne kliknięcie nie może otworzyć okna przed przeniesieniem starych list
const m = await find('paker-app'); await m.waitForSelector('#tabs'); const y = await find('music.youtube.com'); await w(1500); let s = await shown();
ok('widać tylko okno muzyki, w tym samym miejscu', s.length === 1 && s[0].u === 'paker-app:' && Math.abs(s[0].b.width - 1100) < 3 && Math.abs(s[0].b.x - 40) < 30, s); ok('YouTube Music na start', !!y);
ok('język i wygląd z filmów', await m.evaluate(() => document.documentElement.lang === 'pl' && document.documentElement.dataset.theme === 'dark')); await m.screenshot({ path: 'shots/muzyka.png' });
if (full) {
  ok('stare listy i ulubione przeniesione', await m.evaluate(() => JSON.parse(localStorage.getItem('mu-lists') || '[]').some(l => l.name === 'Stara lista' && l.ids.length === 2) && JSON.parse(localStorage.getItem('mu-fav') || '[]').length === 1));
  await m.click('[data-k=lst]'); await m.click('[data-a=grp]'); await w(1500); ok('utwory z listy są w bibliotece', await m.locator('#grid .st').count() === 2, await m.locator('#grid .st').count()); await m.screenshot({ path: 'shots/lista.png' });
  await m.locator('.st').first().click(); await w(2500); const t = () => m.evaluate(() => document.querySelector('#a').textContent); const t1 = await t(); ok('utwór gra', t1 !== '0:00', t1);
  await m.click('[data-a=video]'); await w(2500); s = await shown(); ok('powrót do filmów', s.length === 1 && s[0].u === 'https:', s); const t2 = await t(); ok('własna muzyka gra dalej', t2 !== t1);
  const stoi = () => m.evaluate(() => document.querySelector('#player .main').title === 'Odtwórz');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(x => x.webContents.getURL().startsWith('https:')).webContents.executeJavaScript("(()=>{const c=window.testAudio=new AudioContext(),o=c.createOscillator();o.connect(c.destination);o.start();return c.resume()})()", true));
  let cicho = false; for (let i = 0; i < 40 && !cicho; i++) { await w(250); cicho = await stoi(); } ok('film z dźwiękiem zatrzymuje własną muzykę', cicho); await v.evaluate(() => window.testAudio.close());
  await v.click('#serviceTrigger'); await v.click('[data-service=soundcloud]'); const z = await find('soundcloud.com'); await w(800); s = await shown(); ok('serwis wybrany przy filmach', !!z && s.length === 1 && s[0].u === 'paker-app:', s);
  ok('wspólna blokada reklam', await m.evaluate(async () => { await window.paker.setAdblock(false); return (await window.paker.info()).adblock === false; }) && await v.evaluate(async () => await window.paker.getAdblock() === false));
  await v.evaluate(() => window.paker.setAdblock(true));
}
const gone = new Promise(r => app.process().once('exit', () => r(true))); await app.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find(x => x.isVisible()).close(); }).catch(() => {});
ok('X zamyka cały program', await Promise.race([gone, w(12000).then(() => false)]));
if (full) {
  app = await start(); const v2 = await find('pakersoft.com/wideo'); await v2.waitForSelector('.nmz'); await w(1500); ok('zaczyna się od YouTube', (await shown())[0].u === 'https:'); await v2.click('.nmz'); const m2 = await find('paker-app'); await m2.waitForSelector('#tabs'); await w(1000);
  ok('dane przeniesione tylko raz', await m2.evaluate(() => JSON.parse(localStorage.getItem('mu-lists')).length === 1 && !window.pakerMoved)); await app.close().catch(() => {});
}
srv.close(); console.log(bad ? 'NIEUDANE: ' + bad : 'Filmy i muzyka na komputerze: OK'); process.exit(bad ? 1 : 0);
