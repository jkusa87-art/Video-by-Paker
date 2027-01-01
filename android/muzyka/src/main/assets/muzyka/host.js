/* Cała Twoja Muzyka by Paker — „window.paker” poza komputerem: przeglądarka i Android.
   Na komputerze ten obiekt daje preload.js i ten plik nic nie robi. */
(function () {
  'use strict';
  if (window.paker) return;
  const N = window.PakerNative || null, on = {}, emit = (n, v) => (on[n] || []).forEach(f => f(v));
  const URLS = { ytmusic: 'https://music.youtube.com/', spotify: 'https://open.spotify.com/', tidal: 'https://tidal.com/', deezer: 'https://www.deezer.com/', soundcloud: 'https://soundcloud.com/', apple: 'https://music.apple.com/', amazon: 'https://music.amazon.com/', qobuz: 'https://play.qobuz.com/', bandcamp: 'https://bandcamp.com/' };
  const services = Object.fromEntries(Object.keys(URLS).map(k => [k, 'browser']));
  let meta = null; const parser = () => meta || (meta = import('./metadata.js'));

  /* teksty: plik LRC obok (przeglądarka) albo tagi */
  async function lyricsOf(blob, lrc) {
    const m = await parser();
    if (lrc && lrc.size < 1e6) { const r = m.parseLrc(m.decode(new Uint8Array(await lrc.arrayBuffer()))); if (r.sync || r.text) return r; }
    try {
      for (const y of ((await m.parseBlob(blob, { duration: false, skipCovers: true })).common || {}).lyrics || []) {
        if (y.syncText && y.syncText.length && y.syncText[0].timestamp !== undefined) return { sync: y.syncText.map(k => ({ t: k.timestamp / 1000, x: m.str(k.text) })) };
        const r = m.parseLrc(typeof y === 'string' ? y : y.text || ''); if (r.sync || r.text) return r;
      }
    } catch { /* plik bez tekstu */ }
    return null;
  }
  /* listy M3U: utwór z listy to ten, którego ścieżka zgadza się od końca w największej liczbie części */
  const parts = p => p.replace(/\\/g, '/').split('/').filter(x => x && x !== '.' && x !== '..').map(x => x.normalize('NFC').toLowerCase());
  function match(lines, tracks) {
    const by = new Map(); for (const t of tracks) { const a = parts(t.path || ''), k = a[a.length - 1]; if (k) (by.get(k) || by.set(k, []).get(k)).push([a, t.id]); }
    const ids = []; let missing = 0;
    for (const l of lines) {
      const a = parts(l); let best = null, bn = 0;
      for (const [b, id] of by.get(a[a.length - 1]) || []) { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; if (n > bn) { bn = n; best = id; } }
      if (best) ids.push(best); else missing++;
    }
    return { ids: [...new Set(ids)], missing };
  }
  const ask = (accept, more) => new Promise(ok => {
    const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; Object.assign(i, more || {}); i.hidden = true; document.body.append(i);
    const end = v => { i.remove(); ok(v); }; i.addEventListener('change', () => end([...i.files])); i.addEventListener('cancel', () => end([])); i.click();
  });
  const m3u = (ids, tracks) => { const by = new Map(tracks.map(t => [t.id, t])); return '#EXTM3U\r\n' + ids.map(i => by.get(i)).filter(Boolean).map(t => `#EXTINF:${t.dur || -1},${[t.artist, t.title].filter(Boolean).join(' - ').replace(/[\r\n]/g, ' ')}\r\n${t.path}\r\n`).join(''); };
  async function importList(tracks) {
    const f = (await ask(N ? '' : '.m3u,.m3u8'))[0]; if (!f || f.size > 20e6) return null;
    const m = await parser(), lines = m.decode(new Uint8Array(await f.arrayBuffer())).replace(/^\ufeff/, '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#') && !/^https?:/i.test(l)).slice(0, 50000)
      .map(l => { if (!/^file:/i.test(l)) return l; try { return decodeURIComponent(new URL(l).pathname); } catch { return l; } });
    return { name: f.name.replace(/\.[^.]*$/, ''), ...match(lines, tracks) };
  }
  const safe = n => (n.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim().slice(0, 80) || 'lista') + '.m3u8';
  const base = {
    icon: id => new URL('/favicon.ico', URLS[id]).href,
    iconAlt: id => 'https://www.google.com/s2/favicons?sz=64&domain=' + new URL(URLS[id]).hostname, // gdy strona serwisu nie odda ikony
 on: (n, f) => { (on[n] = on[n] || []).push(f); }, setTray() {}, mini() {}, playing() {}, removeFolder() {}, clearService: async () => false, setLang() {} };

  /* ---------- Android: biblioteka z pamięci telefonu i systemowy odtwarzacz ---------- */
  if (N) {
    document.documentElement.classList.add('and');
    class Remote extends EventTarget {
      constructor() { super(); this.paused = true; this.duration = NaN; this.volume = 1; this.preload = ''; this._r = 1; this._p = 0; this._at = 0; }
      get currentTime() { return this._p + (this.paused ? 0 : (performance.now() - this._at) / 1000 * this._r); }
      rate(x) { this._p = this.currentTime; this._at = performance.now(); this._r = x; }
      set currentTime(s) { this._p = Math.max(0, s); this._at = performance.now(); N.seek(Math.round(this._p * 1000)); this.dispatchEvent(new Event('timeupdate')); }
      play() { N.resume(); return Promise.resolve(); }
      pause() { N.pause(); }
      sync(s) {
        const was = this.paused, d = this.duration; this._p = s.pos / 1000; this._at = performance.now(); this.paused = !s.playing; this.duration = s.dur > 0 ? s.dur / 1000 : NaN;
        if (was !== this.paused) this.dispatchEvent(new Event(this.paused ? 'pause' : 'play'));
        if (d !== this.duration) this.dispatchEvent(new Event('durationchange')); this.dispatchEvent(new Event('timeupdate'));
      }
    }
    const audio = new Remote(); let tracks = [];
    setInterval(() => { if (!audio.paused && !document.hidden) audio.dispatchEvent(new Event('timeupdate')); }, 500);
    window.pakerNative = (n, v) => { if (n === 'lib') tracks = v.tracks; emit(n, v); };
    window.paker = { ...base, kind: 'android', audio, coverUrl: c => 'cover/' + c,
      remote: { net: l => N.net(JSON.stringify(l.map(t => ({ id: t.id, title: t.title, artist: t.artist, cover: t.cover })))), play: (ids, i, r) => N.play(JSON.stringify(ids), i, r), queue: (ids, i) => N.queue(JSON.stringify(ids), i), repeat: r => N.repeat(r), eq: g => N.eq(JSON.stringify(g)), fx: x => N.fx(x.rate, x.keep, x.hall, x.night), plays: () => { try { return JSON.parse(N.plays()); } catch { return {}; } }, sleep: m => N.sleep(m), state: () => N.state() },
      info: async () => ({ version: N.version(), services: { ...services, ...Object.fromEntries(JSON.parse(N.embeds()).map(k => [k, 'app'])) }, icons: {}, hasTray: false, adblock: N.adblock() }), setAdblock: on => N.setAdblock(on),
      lib: async () => { setTimeout(() => N.load()); return { folders: [], tracks: [], scanning: true, perm: N.allowed() }; },
      addFolder: async () => { N.ask(); return false; }, rescan: () => N.load(),
      openUrl: u => N.open(u), openService: async (id, how) => { if (how !== 'browser' && N.svcOpen(id)) return 'app'; N.open(URLS[id]); return 'browser'; },
      svcPlace: r => { const d = devicePixelRatio || 1; r ? N.svcPlace(r.x * d, r.y * d, r.width * d, r.height * d) : N.svcPlace(0, 0, 0, 0); }, svcFocus: () => { if (N.svcFocus) N.svcFocus(); }, svcNav: async a => N.svcNav(a), clearService: async id => { N.svcClear(id); return true; }, video: N.video ? () => N.video() : null,
      lyrics: async id => { try { return await lyricsOf(await (await fetch('track/' + id)).blob()); } catch { return null; } },
      importList: () => importList(tracks), exportList: async (name, ids) => { N.save(safe(name), m3u(ids, tracks)); return false; } };
    return;
  }

  /* ---------- przeglądarka: wskazane foldery i pliki, bez wysyłania ---------- */
  const EXT = /\.(mp3|flac|m4a|aac|ogg|oga|opus|wav)$/i, canPick = typeof window.showDirectoryPicker === 'function', canDir = canPick || ('webkitdirectory' in document.createElement('input') && !/iPhone|iPad|Android/i.test(navigator.userAgent));
  let db = null, dirs = [], loose = [], lib = [], scanning = false, saved = false; // dirs: {name, handle?, files?}
  const files = new Map(), lrcs = new Map(), urls = new Map(), arts = new Map();
  const open = () => db || (db = new Promise((ok, no) => { const r = indexedDB.open('paker-music', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('art'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
  const tx = async (s, w, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(s, w ? 'readwrite' : 'readonly'), r = f(t.objectStore(s)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), sha = async d => hex(await crypto.subtle.digest('SHA-1', d));
  const art = (h, blob) => { if (!arts.has(h)) arts.set(h, URL.createObjectURL(blob)); };
  const view = () => ({ folders: [...dirs.map(d => d.name), ...(loose.length ? [loose.length === 1 ? loose[0].name : loose[0].name + ' + ' + (loose.length - 1)] : [])], tracks: lib, scanning });
  async function* walk(h, path, depth) {
    if (depth > 24) return;
    for await (const [name, e] of h.entries()) {
      if (name.startsWith('.')) continue; const p = path + '/' + name;
      if (e.kind === 'directory') yield* walk(e, p, depth + 1); else if (EXT.test(name) || /\.lrc$/i.test(name)) try { yield [p, await e.getFile()]; } catch { /* plik zniknął */ }
    }
  }
  const granted = async (h, wanted) => { try { return await h.queryPermission({ mode: 'read' }) === 'granted' || (wanted && await h.requestPermission({ mode: 'read' }) === 'granted'); } catch { return false; } };
  async function readTrack(id, path, f, old) {
    if (old && old.mtime === f.lastModified && old.size === f.size && (!old.cover || arts.has(old.cover))) return old;
    const t = { id, path, mtime: f.lastModified, size: f.size, title: f.name.replace(/\.[^.]*$/, ''), artist: '', album: '', aartist: '', no: 0, disc: 0, year: 0, dur: 0, cover: '', gain: 0 };
    try {
      const m = await parser(), r = await m.parseBlob(f, { duration: false }), c = r.common || {}, pic = c.picture && c.picture[0];
      t.title = m.str(c.title) || t.title; t.artist = m.str(c.artist); t.album = m.str(c.album); t.aartist = m.str(c.albumartist) || t.artist;
      t.no = (c.track && c.track.no) || 0; t.disc = (c.disk && c.disk.no) || 0; t.year = c.year || 0; t.dur = Math.round((r.format && r.format.duration) || 0); t.gain = m.gainOf(c);
      if (pic && pic.data && pic.data.length < 12e6 && /^image\/(jpe?g|png|webp)$/i.test(pic.format)) { const h = (await sha(pic.data)).slice(0, 20), b = new Blob([pic.data], { type: pic.format }); if (!arts.has(h)) { art(h, b); await tx('art', 1, s => s.put(b, h)).catch(() => {}); } t.cover = h; }
    } catch { /* bez tagów */ }
    return t;
  }
  let again = false;
  async function scan() {
    if (scanning) { again = true; return; } scanning = true; emit('lib', view());
    try {
      do {
        again = false; const found = [], missing = [];
        for (const d of dirs) {
          if (d.files) found.push(...d.files);
          else if (await granted(d.handle)) { for await (const x of walk(d.handle, d.name, 0)) found.push(x); }
          else missing.push(d.name + '/');
        }
        for (const f of loose) found.push([f.name, f]);
        const old = new Map(lib.map(t => [t.id, t])), keep = lib.filter(t => missing.some(m => t.path.startsWith(m))), out = [];
        files.clear(); lrcs.clear(); const songs = [];
        for (const [p, f] of found) if (/\.lrc$/i.test(p)) lrcs.set(p.slice(0, -4).toLowerCase(), f); else if (EXT.test(p)) songs.push([p, f]);
        let i = 0, n = 0;
        await Promise.all(Array.from({ length: 4 }, async () => { while (i < songs.length) { const k = i++, [p, f] = songs[k], id = (await sha(new TextEncoder().encode(p))).slice(0, 16); files.set(id, f); out[k] = await readTrack(id, p, f, old.get(id)); if (++n % 20 === 0) emit('scan', { n, all: songs.length }); } }));
        lib = [...keep, ...new Map(out.filter(Boolean).map(t => [t.id, t])).values()];
      } while (again);
      if (saved) { const roots = dirs.filter(d => d.handle).map(d => d.name + '/'); await tx('kv', 1, s => s.put(lib.filter(t => roots.some(r => t.path.startsWith(r))), 'tracks')).catch(() => {}); }
    } finally { scanning = false; for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); emit('lib', view()); }
  }
  const saveDirs = async () => { try { await tx('kv', 1, s => s.put(dirs.filter(d => d.handle), 'dirs')); saved = true; } catch { saved = false; } };
  const P = window.paker = { ...base, kind: 'web', canFolder: canDir, get remembers() { return canPick && !loose.length; }, coverUrl: c => arts.get(c) || '',
    info: async () => ({ version: window.PAKER_VERSION || '', services, icons: {}, hasTray: false }), lib: async () => view(),
    async addFolder() {
      if (canPick) {
        let h; try { h = await window.showDirectoryPicker({ id: 'music', startIn: 'music' }); } catch { return false; }
        for (const d of dirs) if (d.handle && await d.handle.isSameEntry(h)) { scan(); return true; }
        let name = h.name; for (let i = 2; dirs.some(d => d.name === name); i++) name = h.name + ' (' + i + ')';
        dirs.push({ name, handle: h }); await saveDirs(); scan(); return true;
      }
      const l = await ask('', { webkitdirectory: true, multiple: true }); if (!l.length) return false;
      const name = l[0].webkitRelativePath.split('/')[0] || 'Music'; dirs = dirs.filter(d => d.name !== name); dirs.push({ name, files: l.map(f => [f.webkitRelativePath || f.name, f]) }); scan(); return true;
    },
    async addFiles() { const l = (await ask('audio/*,.flac,.opus,.lrc', { multiple: true })).filter(f => EXT.test(f.name) || /\.lrc$/i.test(f.name)); if (!l.length) return false; loose = [...new Map([...loose, ...l].map(f => [f.name, f])).values()]; scan(); return true; },
    removeFolder(i) { if (i < dirs.length) { dirs.splice(i, 1); saveDirs(); } else loose = []; scan(); },
    async rescan() { for (const d of dirs) if (d.handle) await granted(d.handle, true); scan(); },
    /* po ponownym otwarciu strony przeglądarka pyta o zgodę na folder przy pierwszym odtworzeniu */
    async prepare(id) {
      if (files.has(id)) return true; const t = lib.find(x => x.id === id), d = t && dirs.find(x => x.handle && t.path.startsWith(x.name + '/'));
      if (!d || !await granted(d.handle, true)) return false;
      try { let h = d.handle; const a = t.path.slice(d.name.length + 1).split('/'); while (a.length > 1) h = await h.getDirectoryHandle(a.shift()); files.set(id, await (await h.getFileHandle(a[0])).getFile()); } catch { return false; }
      scan(); return true;
    },
    trackUrl(id) { if (!urls.has(id)) { while (urls.size > 1) { const [k, u] = urls.entries().next().value; URL.revokeObjectURL(u); urls.delete(k); } /* dwa naraz: płynne przejście */ const f = files.get(id); if (!f) return ''; urls.set(id, URL.createObjectURL(f)); } return urls.get(id); },
    openUrl: u => window.open(u, '_blank', 'noopener'), openService: id => window.open(URLS[id], '_blank', 'noopener'),
    async lyrics(id) { const t = lib.find(x => x.id === id), f = files.get(id); return f && t ? lyricsOf(f, lrcs.get(t.path.replace(/\.[^.]*$/, '').toLowerCase())) : null; },
    async quality(id) { const f = files.get(id); if (!f) return null; const m = await parser(); return m.qualityOf((await m.parseBlob(f, { duration: false, skipCovers: true })).format); },
    importList: () => importList(lib),
    async exportList(name, ids) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([m3u(ids, lib)], { type: 'audio/x-mpegurl' })); a.download = safe(name); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); return true; } };
  (async () => {
    try {
      const d = await tx('kv', 0, s => s.get('dirs')); if (!d || !d.length) return;
      const tr = await tx('kv', 0, s => s.get('tracks')) || [];
      await tx('art', 0, s => { const r = s.openCursor(); r.onsuccess = () => { const c = r.result; if (c) { art(c.key, c.value); c.continue(); } }; return null; });
      dirs = d; saved = true; lib = tr; emit('lib', view()); for (const x of dirs) if (await granted(x.handle)) { scan(); break; }
    } catch { /* tryb prywatny: bez pamięci */ }
  })();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  void P;
})();
