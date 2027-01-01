/* Cała Twoja Muzyka by Paker — interfejs (okno główne): serwisy oraz odtwarzacz własnych plików. */
(function () {
  'use strict';
  const P = window.paker, I18 = window.PakerI18n, $ = (s, r) => (r || document).querySelector(s);
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('mu-' + k)); return v === null ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem('mu-' + k, JSON.stringify(v)); } catch { /* brak miejsca */ } } };
  let saved = ''; try { saved = localStorage.getItem('paker-lang') || ''; } catch { /* brak dostępu */ }
  const lang = I18.pick(saved, navigator.languages), T = I18.translator(lang), NAME = I18.APP_NAMES[lang];
  document.documentElement.lang = lang; document.title = NAME; P.setLang(lang);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const svg = (d, line) => `<svg viewBox="0 0 24 24" aria-hidden="true"${line ? ' fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"' : ''}>${d}</svg>`;
  const IC = {
    film: svg('<path d="M3 5h18v14H3z"/><path d="M10 9v6l5-3z"/>', 1),
    play: svg('<path d="M8 5v14l11-7z"/>'), pause: svg('<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'), prev: svg('<path d="M6 6h2v12H6zM20 6v12l-10-6z"/>'), next: svg('<path d="M16 6h2v12h-2zM4 6v12l10-6z"/>'),
    shuf: svg('<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>', 1), rep: svg('<path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3"/>', 1),
    rep1: svg('<path d="M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3M11 10.5l1.5-1V15"/>', 1),
    vol: svg('<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>', 1), eq: svg('<path d="M6 4v6M6 14v6M12 4v2M12 10v10M18 4v9M18 17v3M4 12h4M10 8h4M16 15h4"/>', 1),
    mini: svg('<path d="M3 5h18v14H3zM12 12h7v5h-7z"/>', 1), sleep: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', 1), heart: svg('<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
    out: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>', 1), win: svg('<path d="M3 5h18v14H3zM3 9h18"/>', 1), trash: svg('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', 1),
    folder: svg('<path d="M3 6h6l2 2h10v11H3z"/>', 1), left: svg('<path d="M15 5l-7 7 7 7"/>', 1), right: svg('<path d="M9 5l7 7-7 7"/>', 1), find: svg('<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>', 1),
    note: svg('<path d="M9 18a3 3 0 1 1-2-2.8V5l12-2v12a3 3 0 1 1-2-2.8V7L9 8.4z"/>'), svc: svg('<path d="M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z"/>'), disc: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>', 1), who: svg('<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>', 1), x: svg('<path d="M6 6l12 12M18 6L6 18"/>', 1),
    list: svg('<path d="M4 6h11M4 11h11M4 16h6"/><path d="M17 19V9l4 2"/><circle cx="15" cy="19" r="2"/>', 1), plus: svg('<path d="M12 5v14M5 12h14"/>', 1), lyr: svg('<path d="M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5"/>', 1),
    net: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 2.6 4 5.6 4 9s-1 6.4-4 9c-3-2.6-4-5.6-4-9s1-6.4 4-9z"/>', 1),
    reload: svg('<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>', 1),
    que: svg('<path d="M4 6h16M4 11h16M4 16h8M16 14.5v6l5-3z"/>', 1), grip: svg('<path d="M5 9h14M5 15h14"/>', 1), up: svg('<path d="M6 14l6-6 6 6"/>', 1), down: svg('<path d="M6 10l6 6 6-6"/>', 1), chart: svg('<path d="M5 20V11M12 20V4M19 20v-6"/>', 1),
    help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.4 9.4a2.7 2.7 0 1 1 3.9 2.4c-.9.5-1.3 1-1.3 2M12 16.9v.1"/>', 1),
    imp: svg('<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>', 1), exp: svg('<path d="M12 15V4M8 8l4-4 4 4M5 20h14"/>', 1),
  };
  const btn = (act, icon, label, cls, extra) => `<button type="button" class="ic ${cls || ''}" data-a="${act}" title="${esc(label)}" aria-label="${esc(label)}" ${extra || ''}>${IC[icon]}</button>`;
  const SV = [['ytmusic', 'YouTube Music', 'YM', 0], ['spotify', 'Spotify', 'S', 140], ['tidal', 'TIDAL', 'T', 205], ['deezer', 'Deezer', 'D', 275], ['soundcloud', 'SoundCloud', 'SC', 22], ['apple', 'Apple Music', 'AM', 340], ['amazon', 'Amazon Music', 'A', 190], ['qobuz', 'Qobuz', 'Q', 240], ['bandcamp', 'Bandcamp', 'BC', 180]];

  /* Serwis albo własna muzyka na start. Domyślnie YouTube Music, bo gra bez konta. */
  const START = ['mine', ...SV.map(s => s[0])]; let begin = store.get('start', 'ytmusic'); if (!START.includes(begin)) begin = 'ytmusic';
  let now = '', site = {}; // serwis widoczny w oknie i jego stan
  let tab = !P.svcPlace ? store.get('tab', 'svc') : begin === 'mine' ? 'trk' : 'svc', sub = null, page = 0, q = '', lib = { folders: [], tracks: [], scanning: false }, info = { version: '', services: {}, icons: {} }, per = 12, moreRecent = false;
  let favs = new Set(store.get('fav', [])), recent = store.get('recent', []), byId = new Map(), lists = store.get('lists', []), level = store.get('level', true), lyr = null;
  /* Utwory z Audius: „found” to wynik na ekranie, „net” to te, które użytkownik grał, polubił albo dodał do listy. */
  const AU = window.PakerAudius; let found = { q: '', st: '', l: [] }, net = new Map(store.get('net', []).filter(t => t && AU.is(t.id)).map(t => [t.id, t])), netT = 0;
  let queue = [], pos = -1, order = [], shuffle = store.get('shuffle', false), repeat = store.get('repeat', 0), sleepAt = 0, sleepT = null, fails = 0;

  /* ---------- dźwięk i korektor ---------- */
  // Na Androidzie gra systemowy odtwarzacz (P.remote), żeby muzyka nie milkła po wyjściu z programu.
  const R = P.remote || null, coverUrl = c => (/^https:/.test(c) ? c : P.coverUrl ? P.coverUrl(c) : 'cover/' + c), trackUrl = id => (AU.is(id) ? AU.url(id) : P.trackUrl ? P.trackUrl(id) : 'track/' + id);
  let au = P.audio || new Audio(), tail = null; au.preload = 'auto'; au.volume = store.get('vol', 0.8); // „tail” to poprzedni utwór, który właśnie cichnie
  const S = window.PakerSound, F = S.F;
  const PRE = [[T('Płaski'), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], [T('Więcej basu'), [6, 5, 4, 2, 0, 0, 0, 0, 0, 0]], [T('Wokal'), [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1]], [T('Więcej góry'), [0, 0, 0, 0, 0, 1, 2, 4, 5, 6]],
    [T('Impreza'), [5, 5, 3, 0, -1, -1, 1, 3, 4, 4]], [T('Akustycznie'), [2, 3, 2, 1, 1, 0, 1, 2, 2, 1]], [T('Mniej basu'), [-8, -6, -4, -2, 0, 0, 0, 0, 0, 0]], [T('Mowa'), [-8, -6, -3, 0, 2, 4, 4, 2, 0, -3]]];
  const FX0 = { rate: 1, keep: false, hall: 0, night: false }, MOOD = [[T('Zwykłe'), 1, 0], [T('Wolniej z pogłosem'), 0.85, 0.35], [T('Szybciej'), 1.2, 0], [T('Duża sala'), 1, 0.6]];
  let gains = store.get('eq', PRE[0][1]).slice(), fx = { ...FX0, ...store.get('fx', {}) }, blend = store.get('blend', 0), chain = null;
  function audioOn() {
    if (R) return;
    if (!chain) { chain = new S.Chain(); chain.fade(au, true, 0); eqApply(); fxApply(); }
    if (chain.ctx.state === 'suspended') chain.ctx.resume();
  }
  // Wzmocnienie pasm obniża całość o tyle samo, żeby dźwięk nie był przesterowany.
  function eqApply() { if (R) { R.eq(gains); return; } if (!chain) return; chain.eq(gains); const t = cur(); chain.level(au, level && t && t.gain || 0); }
  // Tempo zmienia też wysokość dźwięku, jak na płycie; „keep” ją zachowuje.
  function speed(el) { el.preservesPitch = el.webkitPreservesPitch = fx.keep; el.defaultPlaybackRate = el.playbackRate = fx.rate; }
  function fxApply() { if (R) { au.rate(fx.rate); R.fx(fx); return; } speed(au); if (tail) speed(tail); if (chain) { chain.night(fx.night); chain.reverb(fx.hall); } }
  const fxOn = () => fx.rate !== 1 || fx.hall > 0 || fx.night;
  function setFx(x) { fx = { ...fx, ...x }; store.set('fx', fx); fxApply(); const b = $('#player [data-a=eq]'); if (b) b.classList.toggle('on', fxOn()); }

  /* ---------- odtwarzanie ---------- */
  const cur = () => byId.get(queue[order[pos]]);
  function mix(first) {
    order = queue.map((_, i) => i);
    if (shuffle) { for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } if (first >= 0) { order.splice(order.indexOf(first), 1); order.unshift(first); } }
    pos = first >= 0 ? order.indexOf(first) : 0;
  }
  const index = () => { byId = new Map([...found.l, ...net.values(), ...lib.tracks].map(t => [t.id, t])); };
  function keep(ids) {
    const add = ids.filter(i => AU.is(i) && byId.has(i)); if (!add.length) return;
    for (const i of add) { const t = byId.get(i); net.delete(i); net.set(i, t); }
    if (net.size > 1500) { const need = new Set([...favs, ...queue, ...ids, ...recent, ...lists.flatMap(l => l.ids)]); for (const i of net.keys()) { if (net.size <= 1200) break; if (!need.has(i)) net.delete(i); } }
    store.set('net', [...net.values()]); if (R) R.net(add.map(i => byId.get(i)));
  }
  function playList(ids, i) { queue = ids; keep(ids); mix(i); fails = 0; start(); }
  const sendQueue = () => R.play(order.map(i => queue[i]), pos, repeat);
  /* Płynne przejście: nowy utwór rusza na drugim odtwarzaczu, a stary cichnie w tym samym czasie. */
  let armed = true, spare = null;
  function deckSwap(sec) {
    const old = au; cutTail(); au = spare || wire(new Audio()); spare = null; au.preload = 'auto'; au.volume = old.volume; tail = old;
    chain.fade(old, false, sec); chain.fade(au, true, sec); tail.stop = setTimeout(cutTail, sec * 1000 + 150);
  }
  function cutTail() { if (!tail) return; clearTimeout(tail.stop); const t = tail; tail = null; spare = t; t.pause(); if (chain) chain.fade(au, true, 0); }
  const follows = () => (pos + 1 < order.length) || (repeat === 1 && order.length > 1);
  function maybeBlend() {
    if (R || !blend || !armed || tail || !chain || repeat === 2 || au.paused || !isFinite(au.duration) || !follows()) return;
    const left = (au.duration - au.currentTime) / au.playbackRate; if (left > blend || left < 0.4 || au.duration < blend * 3) return;
    armed = false; step(1, true, true);
  }
  async function start(cross) {
    const t = cur(); if (!t) return;
    if (R) sendQueue();
    else {
      audioOn(); // przed czekaniem, bo przeglądarka wymaga kliknięcia
      if (P.prepare && !t.net && !await P.prepare(t.id)) { toast(T('Nie udało się odtworzyć pliku.')); return; }
      if (cur() !== t) return;
      if (cross) deckSwap(blend); else cutTail();
      eqApply(); P.playing(); au.src = trackUrl(t.id); speed(au); au.play().catch(() => {});
    }
    started(t);
  }
  function started(t) {
    armed = true; heard = 0; counted = false; tick = null;
    recent = [t.id, ...recent.filter(x => x !== t.id)].slice(0, 12); store.set('recent', recent);
    meta(t);
    player(); const h = $('#recent').hidden; recentBar(); if (h !== $('#recent').hidden) render(); else marks(); if (!$('#dlg').hidden) { if (view === 'full') fullDlg(); else if (view === 'que') queDlg(); } // pasek zabiera wysokość, więc strona listy liczy się od nowa
  }
  // Nakładka multimediów systemu przyjmuje okładkę tylko jako blob:
  let artUrl = '';
  async function meta(t) {
    if (R || !('mediaSession' in navigator)) return;
    const set = art => { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.album, artwork: art ? [{ src: art }] : [] }); };
    set(t.net ? t.cover : ''); if (!t.cover || t.net) return;
    try { const u = URL.createObjectURL(await (await fetch(coverUrl(t.cover))).blob()); if (cur() !== t) { URL.revokeObjectURL(u); return; } if (artUrl) URL.revokeObjectURL(artUrl); artUrl = u; set(u); } catch { /* bez okładki */ }
  }
  function step(d, auto, cross) {
    if (!queue.length) return;
    if (auto && repeat === 2) { au.currentTime = 0; heard = 0; counted = false; au.play().catch(() => {}); return; }
    if (d < 0 && au.currentTime > 4) { au.currentTime = 0; return; }
    let n = pos + d;
    if (n >= order.length) { if (auto && !repeat) { au.pause(); return; } n = 0; } else if (n < 0) n = order.length - 1;
    pos = n; start(cross);
  }
  function toggle() { if (!cur()) { const l = tracks(); if (l.length) playList(l.map(t => t.id), 0); return; } if (au.paused) { audioOn(); P.playing(); au.play().catch(() => {}); } else au.pause(); }
  const failed = () => { const t = cur(); toast(t && t.net ? T('Nie udało się odtworzyć utworu z internetu.') : T('Nie udało się odtworzyć pliku.')); };
  function wire(el) {
    el.crossOrigin = 'anonymous'; // utwór z internetu przechodzi przez korektor tak samo jak plik
    const on = (n, f) => el.addEventListener(n, () => { if (el === au) f(); }); // cichnący utwór nie steruje programem
    on('playing', () => { fails = 0; });
    for (const e of ['play', 'pause']) on(e, () => { if (au.paused) cutTail(); playIcon(); marks(); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = au.paused ? 'paused' : 'playing'; });
    on('ended', () => step(1, true));
    on('error', () => { if (!cur()) return; failed(); if (++fails < Math.min(5, queue.length)) setTimeout(() => step(1), 900); });
    on('timeupdate', () => { seekUi(); lyrMark(); count(); maybeBlend(); }); on('durationchange', seekUi); return el;
  }
  wire(au);
  /* Statystyki tylko na tym urządzeniu: utwór liczy się po 30 sekundach słuchania albo po połowie. Na Androidzie liczy odtwarzacz, także w tle. */
  let heard = 0, counted = false, tick = null; const month = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  function count() {
    if (R || counted || au.paused) { tick = null; return; } const n = performance.now(), c = au.currentTime, d = isFinite(au.duration) ? au.duration : 0;
    if (tick) { const x = c - tick[1]; if (x > 0 && Math.abs(x - (n - tick[0]) / 1000 * au.playbackRate) < 1) heard += x; } tick = [n, c]; // przewijanie się nie liczy
    if (d && heard >= Math.min(30, d / 2)) { counted = true; const p = store.get('plays', {}), m = p[month()] = p[month()] || {}, id = cur().id; m[id] = (m[id] || 0) + 1; store.set('plays', p); }
  }
  if (!R && 'mediaSession' in navigator) for (const [k, f] of [['play', toggle], ['pause', toggle], ['previoustrack', () => step(-1)], ['nexttrack', () => step(1)], ['seekto', e => { au.currentTime = e.seekTime; }]]) try { navigator.mediaSession.setActionHandler(k, f); } catch { /* nieobsługiwane */ }
  function sleep(min) {
    clearTimeout(sleepT); sleepAt = min ? Date.now() + min * 60000 : 0;
    if (R) R.sleep(min);
    if (min) sleepT = setTimeout(() => { sleepAt = 0; au.pause(); P.playing(); player(); }, min * 60000);
    player();
  }

  /* ---------- widoki ---------- */
  const time = s => { s = Math.floor(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, z = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + z : m + ':' + z; };
  const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const cover = (t, cls, more) => `<span class="logo ${cls || ''} ${t && t.cover ? 'img' : ''}" ${more || ''}><span class="ph" style="--h:${hue(t ? t.album || t.artist || t.title : '')}">${IC.note}</span>${t && t.cover ? `<img alt="" src="${coverUrl(t.cover)}">` : ''}</span>`;
  const col = new Intl.Collator(lang, { sensitivity: 'base', numeric: true }), norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/gi, 'l').toLowerCase();
  const albumKey = t => (t.aartist || '') + '\u0001' + t.album;
  function tracks() {
    if (tab === 'net') return found.l;
    let l = lib.tracks;
    if (tab === 'fav') l = [...net.values(), ...l].filter(t => favs.has(t.id));
    if (sub && sub.kind === 'lst') { l = (listOf(sub.key) || { ids: [] }).ids.map(i => byId.get(i)).filter(Boolean); if (q) { const n = norm(q.trim()); l = l.filter(t => norm(t.title + ' ' + t.artist + ' ' + t.album).includes(n)); } return l; }
    if (sub) l = l.filter(t => (sub.kind === 'alb' ? albumKey(t) : t.artist) === sub.key);
    if (q) { const n = norm(q.trim()); l = l.filter(t => norm(t.title + ' ' + t.artist + ' ' + t.album).includes(n)); }
    return l.slice().sort(sub ? (a, b) => col.compare(a.album, b.album) || a.disc - b.disc || a.no - b.no || col.compare(a.title, b.title) : (a, b) => col.compare(a.title, b.title) || col.compare(a.artist, b.artist));
  }
  const listOf = id => lists.find(l => l.id === id), saveLists = () => store.set('lists', lists);
  function groups() {
    const m = new Map(), n = norm(q.trim());
    if (tab === 'lst') return lists.map(l => { const t = l.ids.map(i => byId.get(i)).filter(Boolean); return { key: l.id, name: l.name, n: t.length, t: t.find(x => x.cover) || t[0] || { title: l.name }, small: T('Utwory: {n}', { n: t.length }) }; }).filter(g => !q || norm(g.name).includes(n)).sort((a, b) => col.compare(a.name, b.name));
    for (const t of lib.tracks) { const key = tab === 'alb' ? albumKey(t) : t.artist, g = m.get(key); if (g) { g.n++; if (!g.t.cover && t.cover) g.t = t; } else m.set(key, { key, n: 1, t }); }
    return [...m.values()].map(g => ({ ...g, name: tab === 'alb' ? g.t.album || T('Nieznany album') : g.key || T('Nieznany wykonawca'), small: tab === 'alb' ? g.t.aartist || T('Nieznany wykonawca') : T('Utwory: {n}', { n: g.n }) }))
      .filter(g => !q || norm(g.name + ' ' + g.small).includes(n)).sort((a, b) => col.compare(a.name, b.name));
  }
  async function netLoad() {
    clearTimeout(netT); const s = q.trim(); if (found.st === 'ok' && found.q === s) return;
    const me = found = { q: s, st: 'load', l: found.l }; let l = [], st = 'ok'; try { l = await AU.list(s); } catch { st = 'err'; }
    if (found !== me) return; found = { q: s, st, l }; index(); page = 0; if (tab === 'net') render();
  }
  function frame() {
    const TB = [['svc', T('Serwisy'), 'svc'], ['trk', T('Utwory'), 'note'], ['alb', T('Albumy'), 'disc'], ['art', T('Wykonawcy'), 'who'], ['lst', T('Listy odtwarzania'), 'list'], ['fav', T('Ulubione'), 'heart'], ['net', 'Audius', 'net']];
    $('#app').innerHTML = `<header><button type="button" class="brand" data-a="about" title="${esc(T('O programie'))}"><img src="icon.png" alt=""><span>${esc(NAME)}</span></button><nav id="tabs">${P.video ? `<button type="button" class="tab" data-a="video">${IC.film}<span>${esc(T('Wideo'))}</span></button>` : ''}${TB.map(([k, n, i]) => `<button type="button" class="tab" data-a="tab" data-k="${k}"${k === 'net' ? ` title="${esc(T('Muzyka niezależnych wykonawców, za darmo i bez konta.'))}"` : ''}>${IC[i]}<span>${esc(n)}</span></button>`).join('')}<button type="button" class="tab" id="howTo" data-a="how">${IC.help}<span>${esc(T('Jak to działa'))}</span></button></nav></header>
      <div id="bar"></div><div id="recent" hidden></div><div id="grid"></div><div id="svg" class="grid-sv" hidden></div><div id="player"></div>`;
  }
  function bar(count, pages) {
    const n = tab === 'svc' ? '' : `<label class="search">${IC.find}<input id="q" type="search" placeholder="${esc(tab === 'net' ? T('Szukaj w Audius…') : T('Szukaj w moich plikach…'))}" value="${esc(q)}"></label>`;
    const f = document.activeElement && document.activeElement.id === 'q', at = f ? $('#q').selectionStart : 0;
    $('#bar').innerHTML = `<div id="crumbs">${sub ? btn('back', 'left', T('Wróć')) : ''}<b>${esc(sub ? sub.name : { svc: T('Serwisy'), trk: T('Utwory'), alb: T('Albumy'), art: T('Wykonawcy'), lst: T('Listy odtwarzania'), fav: T('Ulubione'), net: q ? 'Audius' : T('Popularne teraz') }[tab])}</b><small id="cnt">${lib.scanning && tab !== 'svc' && tab !== 'net' ? esc(T('Skanowanie…')) : count === null || (tab === 'net' && !count) ? '' : count}</small></div>${n}
      ${tab === 'trk' && !sub ? btn('stat', 'chart', T('Najczęściej słuchane'), '', 'data-s="m"') : ''}${tab !== 'lst' ? '' : sub ? btn('exp', 'exp', T('Eksportuj listę (M3U)')) + btn('dell', 'trash', T('Usuń listę')) : btn('newl', 'plus', T('Nowa lista')) + btn('imp', 'imp', T('Importuj listę (M3U)'))}${tab === 'svc' ? '' : tab === 'net' ? btn('nsite', 'out', T('Otwórz na stronie Audius')) : P.kind === 'android' ? btn('scan', 'rep', T('Odśwież bibliotekę')) : btn('folders', 'folder', T('Foldery z muzyką'))}${pages > 1 ? `<div id="pager"><button type="button" data-a="pg" data-d="-1" ${page ? '' : 'disabled'} aria-label="${esc(T('Poprzednia strona'))}">${IC.left}</button><span>${page + 1} / ${pages}</span><button type="button" data-a="pg" data-d="1" ${page < pages - 1 ? '' : 'disabled'} aria-label="${esc(T('Następna strona'))}">${IC.right}</button></div>` : ''}`;
    if (f && $('#q')) { $('#q').focus(); $('#q').setSelectionRange(at, at); }
  }
  function services() {
    $('#svg').classList.toggle('emb', !!P.svcPlace);
    if (P.svcPlace) return embedded();
    $('#svg').innerHTML = SV.map(([id, n, a, h]) => {
      const inApp = info.services[id] === 'app', ico = P.icon ? P.icon(id) : info.icons[id] && `icon/${id}?v=${info.icons[id]}`;
      return `<div class="sv${P.kind === 'web' && id === 'ytmusic' ? ' main' : ''}"><button type="button" class="go" data-a="svc" data-id="${id}"><span class="logo ${ico ? 'img' : ''}"><span class="ph" style="--h:${h}">${a}</span>${ico ? `<img alt="" src="${ico}">` : ''}</span><span><b>${n}</b><small>${esc(P.kind === 'web' ? id === 'ytmusic' ? T('Słuchaj bez logowania. Otwiera się w nowej karcie.') : T('Otwiera się w nowej karcie') : P.kind === 'android' ? T('Otwiera się w aplikacji serwisu albo w przeglądarce') : inApp ? T('Otwiera się w oknie programu') : T('Otwiera się w oknie przeglądarki'))}</small></span></button>${P.kind ? '' : btn('alt', inApp ? 'out' : 'win', inApp ? T('Otwórz w przeglądarce') : T('Otwórz w oknie programu'), '', `data-id="${id}" data-h="${inApp ? 'browser' : 'app'}"`) + btn('wipe', 'trash', T('Usuń dane logowania'), '', `data-id="${id}"`)}</div>`;
    }).join('') + `<p class="note">${esc(T('Logujesz się na stronie serwisu. Program nie odczytuje hasła.'))}</p>`;
  }
  /* serwisy w oknie: pasek z ikonami, a pod nim strona serwisu */
  function embedded() {
    const box = $('#svg'); if (!$('#svcArea')) box.innerHTML = '<div id="svcBar"></div><div id="svcArea"></div>';
    const chip = ([id, n, a, h]) => { const ico = P.icon ? P.icon(id) : info.icons[id] && `icon/${id}?v=${info.icons[id]}`, out = info.services[id] !== 'app'; return `<button type="button" class="sc ${id === now ? 'on' : ''}" data-a="svc" data-id="${id}" title="${esc(n + (out ? ' – ' + T(P.kind ? 'Otwiera się w aplikacji serwisu albo w przeglądarce' : 'Otwiera się w oknie przeglądarki') : ''))}" ${id === now ? 'aria-current="true"' : ''}><span class="logo sm ${ico ? 'img' : ''}"><span class="ph" style="--h:${h}">${a}</span>${ico ? `<img alt="" src="${ico}">` : ''}</span><b>${n}</b>${out ? IC.out : ''}</button>`; };
    const keep = $('#svcBar .scs') ? $('#svcBar .scs').scrollLeft : 0;
    $('#svcBar').innerHTML = `<div class="scs">${SV.slice().sort((a, b) => (info.services[b[0]] === 'app') - (info.services[a[0]] === 'app')).map(chip).join('')}</div>${now ? `<div class="scn">${btn('sback', 'left', T('Wróć'), '', site.back ? '' : 'disabled')}${btn('sre', 'reload', T('Odśwież'))}${btn('sout', 'out', T('Otwórz w przeglądarce'))}${btn('wipe', 'trash', T('Usuń dane logowania'), 'hm', `data-id="${now}"`)}</div>` : ''}`;
    $('#svcBar .scs').scrollLeft = keep;
    const name = (SV.find(s => s[0] === now) || [])[1];
    $('#svcArea').innerHTML = !now ? `<div class="empty"><img class="anim big" src="icon-anim.webp" alt=""><p>${esc(T('Wybierz serwis z paska u góry.'))}</p></div>`
      : site.failed ? `<div class="empty"><p>${esc(T('Nie udało się otworzyć strony'))}: ${name}</p><button type="button" class="btn" data-a="sre">${esc(T('Spróbuj ponownie'))}</button></div>`
      : `<div class="empty"><span class="spin"></span><p>${esc(T('Wczytywanie strony…'))}</p></div>`;
    place();
  }
  /* strona serwisu leży nad programem, więc chowamy ją pod oknami i ustawieniami */
  let spot = ''; const covered = () => !$('#dlg').hidden || !!$('#paker-set') || !!$('#paker-lang-pop') || document.documentElement.classList.contains('mini');
  function place() {
    if (!P.svcPlace) return; const a = $('#svcArea'), r = a && now && tab === 'svc' && !site.failed && !covered() ? a.getBoundingClientRect() : null;
    const k = r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : ''; if (k === spot) return; spot = k; if (a) a.toggleAttribute('data-okno', !!r); P.svcPlace(r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null);
  }
  /* pilot telewizora: strona serwisu to osobne okno, więc zaznaczenie przechodzi do niego */
  window.PakerPilotEdge = d => { if (d !== 'okno' || !spot || !P.svcFocus) return false; P.svcFocus(); return true; };
  async function openSvc(id, how) {
    if (!P.svcPlace) return P.openService(id, how);
    const r = await P.openService(id, how); if (r !== 'app') return;
    if (now !== id) { now = id; site = {}; } if (tab === 'svc') services();
  }
  function render() {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.k === tab));
    const g = $('#grid'), sv = tab === 'svc'; g.hidden = sv; $('#svg').hidden = !sv; recentBar(); idle(); place();
    $('#bar').hidden = sv && !!P.svcPlace; if (sv) { if (!P.svcPlace) bar(null, 1); services(); return; }
    const isG = !sub && (tab === 'alb' || tab === 'art' || tab === 'lst'), all = isG ? groups() : tracks();
    if ($('#bar').childElementCount === 0) bar(all.length, 1);
    const cols = Math.max(1, Math.floor((g.clientWidth - 22) / 290)), rows = Math.max(1, Math.floor((g.clientHeight - 6) / 82));
    per = cols * rows; g.style.setProperty('--cols', cols); g.style.setProperty('--rows', rows);
    const pages = Math.max(1, Math.ceil(all.length / per)); page = Math.min(page, pages - 1); bar(all.length, pages);
    const part = all.slice(page * per, page * per + per);
    if (!all.length && isG && tab === 'lst' && !q) {
      g.innerHTML = `<div class="empty"><img class="anim big" src="icon-anim.webp" alt=""><p>${esc(T('Nie masz jeszcze list. Utwórz nową albo zaimportuj plik M3U.'))}</p><button type="button" class="btn" data-a="newl">${esc(T('Nowa lista'))}</button></div>`;
      return;
    }
    if (tab === 'net' && !found.st) netLoad();
    if (!all.length && tab === 'net') {
      g.innerHTML = found.st === 'ok' ? `<div class="empty"><p>${esc(T('Nic nie znaleziono.'))}</p></div>` : found.st === 'err' ? `<div class="empty"><img class="anim big" src="icon-anim.webp" alt=""><p>${esc(T('Nie udało się połączyć z Audius. Sprawdź internet.'))}</p><button type="button" class="btn" data-a="nre">${esc(T('Spróbuj ponownie'))}</button></div>`
        : `<div class="empty"><span class="spin"></span><p>${esc(T('Muzyka niezależnych wykonawców, za darmo i bez konta.'))}</p></div>`;
      return;
    }
    if (!all.length) {
      const none = !lib.tracks.length, web = P.kind === 'web', and = P.kind === 'android', ask = and && !lib.perm;
      g.innerHTML = `<div class="empty"><img class="anim big" src="icon-anim.webp" alt=""><p>${esc(lib.scanning ? T('Skanowanie…') : none ? (ask ? T('Zezwól na dostęp do muzyki, aby zobaczyć utwory z telefonu.') : and ? T('Nie znaleziono muzyki w pamięci telefonu.') : T('Dodaj folder z muzyką, a program ułoży utwory, albumy i wykonawców.') + (web ? ' ' + T('Pliki zostają na tym urządzeniu i nigdzie nie są wysyłane.') : '')) : tab === 'fav' && !q ? T('Nie ma tu jeszcze ulubionych. Kliknij serce przy utworze.') : T('Nic nie znaleziono.'))}</p>${none && !lib.scanning ? `<span class="rowb">${and && !ask ? `<button type="button" class="btn" data-a="scan">${esc(T('Odśwież bibliotekę'))}</button>` : web && !P.canFolder ? '' : `<button type="button" class="btn" data-a="add">${esc(ask ? T('Zezwól') : T('Dodaj folder'))}</button>`}${web ? `<button type="button" class="btn" data-a="files">${esc(T('Dodaj pliki'))}</button>` : ''}</span>` : ''}</div>`;
      return;
    }
    g.innerHTML = isG ? part.map((x, i) => `<div class="st" tabindex="0" role="button" data-a="grp" data-i="${page * per + i}">${cover(x.t)}<span class="tx"><b>${esc(x.name)}</b><small>${esc(x.small)}</small></span></div>`).join('')
      : part.map((t, i) => `<div class="st trk" tabindex="0" role="button" data-a="trk" data-i="${page * per + i}" data-id="${t.id}">${cover(t)}<span class="tx"><b>${esc(t.title)}</b><small>${esc([t.artist || T('Nieznany wykonawca'), t.album].filter(Boolean).join(' · '))}</small></span><span class="du">${t.dur ? time(t.dur) : ''}</span>${sub && sub.kind === 'lst' ? btn('rml', 'x', T('Usuń z listy'), 'pl', `data-id="${t.id}"`) : btn('addl', 'plus', T('Dodaj do listy'), 'pl', `data-id="${t.id}"`)}${heart(t.id, 'fav')}</div>`).join('');
    marks();
  }
  const heart = (id, cls) => { const on = favs.has(id), l = on ? T('Usuń z ulubionych') : T('Dodaj do ulubionych'); return `<button type="button" class="${cls} fav ${on ? 'on' : ''}" data-a="fav" data-id="${id}" title="${esc(l)}" aria-label="${esc(l)}">${IC.heart}</button>`; };
  function marks() { const t = cur(); document.querySelectorAll('#grid .st[data-id]').forEach(e => e.classList.toggle('cur', !!t && e.dataset.id === t.id)); }
  function recentBar() {
    const el = $('#recent'), l = recent.map(i => byId.get(i)).filter(Boolean); el.hidden = tab !== 'trk' || !!sub || !!q || !l.length; if (el.hidden) return;
    el.innerHTML = `<b>${esc(T('Ostatnio słuchane'))}</b><div class="rl">${(moreRecent ? l : l.slice(0, 3)).map(t => `<button type="button" class="rc" data-a="rec" data-id="${t.id}">${cover(t, 'sm')}<span>${esc(t.title)}</span></button>`).join('')}</div>${l.length > 3 ? `<button type="button" class="more" data-a="more">${esc(moreRecent ? T('Pokaż mniej') : T('Pokaż więcej'))}</button>` : ''}`;
  }
  /* pusty odtwarzacz nie zabiera miejsca serwisowi */
  const idle = () => { $('#player').hidden = tab === 'svc' && !!P.svcPlace && !cur() && !document.documentElement.classList.contains('mini'); };
  function player() {
    const t = cur(), m = document.documentElement.classList.contains('mini'), r = [T('Powtarzanie: wyłączone'), T('Powtarzanie: wszystko'), T('Powtarzanie: jeden utwór')][repeat];
    $('#player').innerHTML = `${cover(t, 'big', t && !m ? `role="button" tabindex="0" data-a="full" title="${esc(T('Pełny ekran'))}" aria-label="${esc(T('Pełny ekran'))}"` : '')}<div class="now"><b>${esc(t ? t.title : T('Wybierz utwór albo otwórz serwis'))}</b><span class="np">${esc(t ? [t.artist || T('Nieznany wykonawca'), t.album].filter(Boolean).join(' · ') : '')}</span><div class="seek"><span id="a">0:00</span><input id="sk" type="range" min="0" max="1000" value="0" aria-label="${esc(T('Pozycja w utworze'))}" ${t ? '' : 'disabled'}><span id="b">0:00</span><em class="ql"></em></div></div>
      <div class="ctl">${btn('shuf', 'shuf', T('Losowo'), 'hm ' + (shuffle ? 'on' : ''), `aria-pressed="${shuffle}"`)}${btn('prev', 'prev', T('Poprzedni'))}<button type="button" class="main" data-a="play"></button>${btn('next', 'next', T('Następny'))}${btn('rep', repeat === 2 ? 'rep1' : 'rep', r, 'hm ' + (repeat ? 'on' : ''))}</div>
      <div class="side">${t && !m ? heart(t.id, 'ic hm') + btn('lyr', 'lyr', T('Tekst utworu'), 'hm nt') + btn('que', 'que', T('Kolejka'), 'hm') : ''}${btn('eq', 'eq', T('Dźwięk'), 'hm ' + (fxOn() ? 'on' : ''))}${btn('sleep', 'sleep', sleepAt ? T('Timer snu: {n} min', { n: Math.ceil((sleepAt - Date.now()) / 60000) }) : T('Timer snu'), 'hm ' + (sleepAt ? 'on' : ''))}${P.kind ? '' : btn('mini', 'mini', m ? T('Wróć do pełnego okna') : T('Miniodtwarzacz'), m ? 'on' : '')}<span class="vol hm">${IC.vol.replace('<svg', '<svg width="20" height="20"')}<input id="vl" type="range" min="0" max="100" value="${Math.round(au.volume * 100)}" aria-label="${esc(T('Głośność'))}"></span></div>`;
    playIcon(); seekUi(); idle(); place(); quality();
  }
  function playIcon() { document.querySelectorAll('#player .main, .full .main').forEach(b => { b.innerHTML = au.paused ? IC.play : IC.pause; b.title = b.ariaLabel = au.paused ? T('Odtwórz') : T('Pauza'); }); }
  let drag = false;
  function seekUi() {
    const d = isFinite(au.duration) ? au.duration : (cur() || {}).dur || 0;
    for (const [k, x, y] of [['#sk', '#a', '#b'], ['#fsk', '#fa', '#fb']]) { const s = $(k); if (!s) continue; if (!drag) { s.value = d ? Math.round(au.currentTime / d * 1000) : 0; $(x).textContent = time(au.currentTime); } $(y).textContent = time(d); }
  }
  /* Co naprawdę gra: format, bity i częstotliwość z pliku, np. „FLAC 24 bit / 96 kHz”. */
  let ql = { id: '', s: '' };
  function qShow() { const t = cur(), v = t && ql.id === t.id ? ql.s : ''; document.querySelectorAll('.ql').forEach(e => { e.textContent = v; e.classList.toggle('hi', !!ql.hi); }); }
  async function quality(f) {
    const t = cur(); if (!t) return; if (ql.id !== t.id || f) { if (!f && R) return qShow(); if (!f) { ql = { id: t.id, s: '' }; f = P.quality ? await P.quality(t.id).catch(() => null) : null; if (cur() !== t) return; }
      const n = x => String(Math.round(x * 10) / 10); ql = { id: t.id, hi: !!(f && f.lossless), s: !f || !f.codec ? '' : f.codec + ' ' + (f.lossless ? [f.bits && f.bits + ' bit', f.rate && n(f.rate / 1000) + ' kHz'] : [f.kbps && f.kbps + ' kb/s', f.rate && n(f.rate / 1000) + ' kHz']).filter(Boolean).join(' / ') }; }
    qShow();
  }

  /* ---------- okna i komunikaty ---------- */
  let tt; function toast(s) { const e = $('#toast'); e.textContent = s; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => { e.hidden = true; }, 3500); }
  let back = null, view = '';
  function dialog(title, body, kind) { lyr = null; view = kind || ''; if ($('#dlg').hidden) back = document.activeElement; $('#dlg').innerHTML = `<div class="box ${kind || ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dh"><b>${esc(title)}</b>${btn('close', 'x', T('Zamknij'))}</div>${body}</div>`; $('#dlg').hidden = false; $('#dlg button').focus(); }
  function close() { $('#dlg').hidden = true; if ($('#dlg iframe')) $('#dlg').innerHTML = ''; lyr = null; view = ''; if (back && back.isConnected) back.focus(); }
  function eqDlg() {
    const at = view === 'snd' ? $('.sbody').scrollTop : 0, sl = (id, n, min, max, st, v, txt) => `<label class="sl"><span>${esc(n)}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${st}" value="${v}"><output>${txt}</output></label>`;
    const ck = (id, on, n, d) => `<label class="chk"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${esc(n)}${d ? `<small>${esc(d)}</small>` : ''}</span></label>`, chip = (a, i, n, on) => `<button type="button" class="btn ${on ? '' : 'off'}" data-a="${a}" data-i="${i}" aria-pressed="${on}">${esc(n)}</button>`;
    dialog(T('Dźwięk'), `<div class="sbody"><h4>${esc(T('Korektor'))}</h4><div class="eqz">${F.map((f, i) => `<label><input type="range" min="-12" max="12" step="0.5" value="${gains[i]}" data-eq="${i}">${f < 1000 ? f : f / 1000 + 'k'}</label>`).join('')}</div><div class="rowb">${PRE.map((p, i) => chip('pre', i, p[0], String(p[1]) === String(gains))).join('')}</div>
      <div class="rowb"><button type="button" class="btn off wi" data-a="prof">${IC.imp}<span>${esc(T('Wczytaj profil słuchawek'))}</span></button><small class="hint">${esc(T('Plik AutoEq albo Equalizer APO dla Twojego modelu słuchawek.'))}</small></div>
      <h4>${esc(T('Tempo i pogłos'))}</h4><div class="rowb">${MOOD.map((p, i) => chip('mood', i, p[0], p[1] === fx.rate && p[2] === fx.hall)).join('')}</div>
      ${sl('fxr', T('Tempo'), 0.5, 1.5, 0.05, fx.rate, pct(fx.rate))}${sl('fxh', T('Pogłos'), 0, 1, 0.05, fx.hall, pct(fx.hall))}${ck('fxk', fx.keep, T('Zachowaj wysokość dźwięku'))}
      <h4>${esc(T('Głośność'))}</h4>${ck('fxn', fx.night, T('Tryb nocny'), T('Ścisza głośne fragmenty i podbija ciche.'))}${R ? '' : ck('lvl', level, T('Wyrównaj głośność utworów (tagi ReplayGain)')) + sl('fxb', T('Płynne przejścia'), 0, 12, 1, blend, secs(blend))}
      <p class="dtext">${esc(T('Działa dla własnych plików. Serwisy mają swoje ustawienia dźwięku.'))}</p></div>`, 'snd');
    $('.sbody').scrollTop = at;
  }
  const pct = v => Math.round(v * 100) + '%', secs = v => (v ? v + ' s' : T('Wyłączone'));
  function profile() {
    const i = document.createElement('input'); i.type = 'file'; i.hidden = true; if (!P.kind) i.accept = '.txt'; document.body.append(i); i.addEventListener('cancel', () => i.remove());
    i.addEventListener('change', async () => { const f = i.files[0]; i.remove(); if (!f) return; const g = f.size < 1e6 ? S.readProfile(await f.text()) : null; if (!g) { toast(T('To nie jest profil słuchawek.')); return; } gains = g; store.set('eq', gains); eqApply(); if (view === 'snd') eqDlg(); toast(T('Wczytano profil: {s}', { s: f.name.replace(/\.[^.]*$/, '') })); });
    i.click();
  }
  /* ---------- kolejka ---------- */
  const QMAX = 200; let qFrom = 0;
  function queDlg() {
    const at = view === 'que' && $('.que') ? $('.que').scrollTop : 0; qFrom = Math.max(0, pos); const l = order.slice(qFrom, qFrom + QMAX).map(i => byId.get(queue[i])), rest = order.length - qFrom - l.length;
    dialog(T('Kolejka'), `<div class="que">${l.map((t, i) => { const k = qFrom + i, n = t ? t.title : '?'; return `<div class="qi ${i ? '' : 'on'}" data-k="${k}">${i ? `<span class="grip" aria-hidden="true">${IC.grip}</span>` : `<span class="grip">${IC.note}</span>`}<button type="button" class="qt" data-a="qgo" data-k="${k}"><b>${esc(n)}</b><small>${esc(t ? t.artist || T('Nieznany wykonawca') : '')}</small></button>${i ? btn('qup', 'up', T('Wyżej'), '', `data-k="${k}" ${i > 1 ? '' : 'disabled'}`) + btn('qdn', 'down', T('Niżej'), '', `data-k="${k}" ${k < order.length - 1 ? '' : 'disabled'}`) + btn('qrm', 'x', T('Usuń z kolejki'), '', `data-k="${k}"`) : ''}</div>`; }).join('')}${l.length < 2 ? `<p class="dtext">${esc(T('Dalej nic nie ma. Dodaj utwór przyciskiem plus przy jego nazwie.'))}</p>` : ''}${rest > 0 ? `<p class="dtext">+ ${rest}</p>` : ''}</div>${l.length > 1 ? `<div class="rowb"><button type="button" class="btn off" data-a="qlist">${esc(T('Zapisz jako listę'))}</button><button type="button" class="btn off" data-a="qclr">${esc(T('Wyczyść następne'))}</button></div>` : ''}`, 'quebox');
    view = 'que'; $('.que').scrollTop = at;
  }
  function qDone(show) { if (R) R.queue(order.map(i => queue[i]), pos); if (show !== false) queDlg(); }
  function qMove(a, b) { if (a <= pos || b <= pos || a >= order.length || b >= order.length || a === b) return; order.splice(b, 0, order.splice(a, 1)[0]); qDone(); }
  function qDrop(k, n) { const gone = order.splice(k, n).sort((a, b) => b - a), g = new Set(gone); const map = []; let j = 0; queue.forEach((_, i) => { map[i] = g.has(i) ? -1 : j++; }); queue = queue.filter((_, i) => !g.has(i)); order = order.map(i => map[i]); qDone(); }
  function qAdd(id, next) { keep([id]); if (!cur()) return playList([id], 0); queue = [...queue, id]; order.splice(next ? pos + 1 : order.length, 0, queue.length - 1); qDone(false); }
  document.addEventListener('pointerdown', e => {
    const g = e.target.closest && e.target.closest('.qi:not(.on) .grip'); if (!g || e.button) return; e.preventDefault();
    const row = g.parentElement, box = row.parentElement, from = +row.dataset.k; row.classList.add('drag');
    const move = m => {
      const o = box.getBoundingClientRect(); if (m.clientY < o.top + 30) box.scrollTop -= 12; else if (m.clientY > o.bottom - 30) box.scrollTop += 12;
      const rows = [...box.querySelectorAll('.qi:not(.on):not(.drag)')], next = rows.find(x => { const r = x.getBoundingClientRect(); return m.clientY < r.top + r.height / 2; });
      if (next) { if (row.nextElementSibling !== next) next.before(row); } else if (rows.length && rows[rows.length - 1].nextElementSibling !== row) rows[rows.length - 1].after(row);
    };
    const end = () => { document.removeEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) document.removeEventListener(n, end); if (!row.isConnected) return; row.classList.remove('drag'); const to = qFrom + [...box.querySelectorAll('.qi')].indexOf(row); if (to !== from) qMove(from, to); };
    document.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, end); // wiersz zmienia miejsce, więc słucha cały dokument
  });
  /* ---------- najczęściej słuchane ---------- */
  function statDlg(span) {
    const p = R ? R.plays() : store.get('plays', {}), m = month(), n = new Map();
    for (const [k, v] of Object.entries(p)) if (span === 'all' || (span === 'y' ? k.slice(0, 4) === m.slice(0, 4) : k === m)) for (const [id, c] of Object.entries(v)) if (byId.has(id)) n.set(id, (n.get(id) || 0) + c);
    const l = [...n].sort((a, b) => b[1] - a[1]), sum = l.reduce((a, x) => a + x[1], 0), top = l.slice(0, 10), max = top.length ? top[0][1] : 1;
    dialog(T('Najczęściej słuchane'), `<div class="rowb">${[['m', T('Ten miesiąc')], ['y', T('Ten rok')], ['all', T('Od początku')]].map(([k, x]) => `<button type="button" class="btn ${k === span ? '' : 'off'}" data-a="stat" data-s="${k}" aria-pressed="${k === span}">${esc(x)}</button>`).join('')}</div>
      <div class="tops">${top.map(([id, c], i) => { const t = byId.get(id); return `<button type="button" class="tp" data-a="top" data-i="${i}" style="--w:${Math.round(c / max * 100)}%"><i>${i + 1}</i>${cover(t, 'sm')}<span><b>${esc(t.title)}</b><small>${esc(t.artist || T('Nieznany wykonawca'))}</small></span><em>${c}×</em></button>`; }).join('') || `<p class="dtext">${esc(T('Jeszcze nic tu nie ma. Utwór liczy się po 30 sekundach słuchania.'))}</p>`}</div>${top.length ? `<p class="dtext">${esc(T('Odtworzenia: {n}. Różne utwory: {m}.', { n: sum, m: l.length }))} ${esc(T('Liczone tylko na tym urządzeniu.'))}</p>` : ''}`);
    tops = top.map(x => x[0]);
  }
  let tops = [];
  /* ---------- pełny ekran: okładka, tekst i kolory z okładki ---------- */
  let tint = { c: '', v: null };
  async function colors(t) {
    if (!t.cover) { const h = hue(t.album || t.artist || t.title); return [`hsl(${h} 55% 30%)`, `hsl(${(h + 40) % 360} 55% 16%)`]; }
    if (tint.c === t.cover && tint.v) return tint.v;
    try {
      const im = new Image(); if (t.net) im.crossOrigin = 'anonymous'; im.src = coverUrl(t.cover); await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 32, 32);
      const d = x.getImageData(0, 0, 32, 32).data, b = Array.from({ length: 18 }, () => [0, 0, 0]); let gray = 0;
      for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, u = d[i + 2] / 255, mx = Math.max(r, g, u), mn = Math.min(r, g, u), s = mx - mn; gray += mx; if (s < 0.08) continue; const h = (mx === r ? (g - u) / s + 6 : mx === g ? (u - r) / s + 2 : (r - g) / s + 4) * 60 % 360, k = b[Math.floor(h / 20)]; k[0] += s; k[1] += h * s; k[2] += s * s; }
      const o = b.filter(k => k[0] > 6).sort((p, q) => q[0] - p[0]).map(k => [k[1] / k[0], Math.min(70, 25 + k[2] / k[0] * 70)]), l = Math.round(16 + gray / 1024 * 14);
      const v = o.length ? [`hsl(${Math.round(o[0][0])} ${Math.round(o[0][1])}% ${l}%)`, `hsl(${Math.round((o[1] || o[0])[0])} ${Math.round((o[1] || o[0])[1])}% 12%)`] : [`hsl(220 8% ${l}%)`, 'hsl(220 8% 11%)'];
      tint = { c: t.cover, v }; return v;
    } catch { return ['hsl(220 30% 24%)', 'hsl(220 30% 12%)']; }
  }
  async function fullDlg() {
    const t = cur(); if (!t) return; const [r, c] = await Promise.all([t.net ? null : P.lyrics(t.id).catch(() => null), colors(t)]); if (cur() !== t) return;
    const has = r && (r.sync || r.text), act = document.activeElement, keep = view === 'full' && act && act.closest('.full') && act.dataset.a;
    dialog(t.title, `<div class="fcov">${cover(t, 'huge')}<h2>${esc(t.title)}</h2><p>${esc([t.artist || T('Nieznany wykonawca'), t.album].filter(Boolean).join(' · '))}</p><em class="ql"></em></div>
      <div class="lyr" tabindex="0">${r && r.sync ? r.sync.map(l => `<button type="button" data-a="lseek" data-t="${l.t}">${esc(l.x) || '♪'}</button>`).join('') : r && r.text ? `<p>${esc(r.text)}</p>` : `<p class="dtext">${esc(t.net ? T('Ten utwór nie ma tekstu.') : T('Ten plik nie ma tekstu. Dodaj go w tagach albo umieść obok plik LRC o tej samej nazwie.'))}</p>`}</div>
      <div class="fctl"><div class="seek"><span id="fa">0:00</span><input id="fsk" type="range" min="0" max="1000" value="0" aria-label="${esc(T('Pozycja w utworze'))}"><span id="fb">0:00</span></div><div class="ctl">${btn('que', 'que', T('Kolejka'))}${btn('prev', 'prev', T('Poprzedni'))}<button type="button" class="main" data-a="play"></button>${btn('next', 'next', T('Następny'))}${btn('eq', 'eq', T('Dźwięk'))}</div></div>`, 'full' + (has ? '' : ' nolyr'));
    view = 'full'; const b = $('#dlg .full'); b.style.setProperty('--c1', c[0]); b.style.setProperty('--c2', c[1]); (keep && $(`.full [data-a=${keep}]`) || $('.full .main')).focus({ preventScroll: true });
    lyr = { s: r && r.sync || [], i: -1 }; lyrMark(); playIcon(); seekUi(); qShow();
  }
  function sleepDlg() { dialog(T('Timer snu'), `<div class="rowb">${[15, 30, 45, 60, 90].map(n => `<button type="button" class="btn off" data-a="slp" data-n="${n}">${esc(T('{n} min', { n }))}</button>`).join('')}<button type="button" class="btn" data-a="slp" data-n="0">${esc(T('Wyłącz'))}</button></div>`); }
  function foldersDlg() { dialog(T('Foldery z muzyką'), `${lib.folders.map((f, i) => `<div class="fl"><span title="${esc(f)}">${esc(f)}</span>${btn('rmf', 'x', T('Usuń folder z listy'), '', `data-i="${i}"`)}</div>`).join('')}${P.kind === 'web' && !P.remembers ? `<p class="dtext">${esc(T('Ta przeglądarka nie zapamiętuje plików. Po ponownym otwarciu strony dodaj je jeszcze raz.'))}</p>` : ''}<div class="rowb">${P.kind === 'web' && !P.canFolder ? '' : `<button type="button" class="btn" data-a="add">${esc(T('Dodaj folder'))}</button>`}${P.kind === 'web' ? `<button type="button" class="btn" data-a="files">${esc(T('Dodaj pliki'))}</button>` : ''}<button type="button" class="btn off" data-a="scan">${esc(T('Odśwież bibliotekę'))}</button></div>`); }
  const newForm = id => `<form id="nl" data-id="${id || ''}" class="rowb"><input id="nln" class="tin" maxlength="80" placeholder="${esc(T('Nazwa listy'))}" aria-label="${esc(T('Nazwa listy'))}"><button class="btn">${esc(T('Utwórz'))}</button></form>`;
  function newlDlg(id) { dialog(T('Nowa lista'), newForm(id)); $('#nln').focus(); }
  function addlDlg(id) { const t = byId.get(id); dialog(t ? t.title : T('Dodaj do listy'), `<div class="lls"><button type="button" class="ci" data-a="qnext" data-id="${id}">${IC.next}<span>${esc(T('Odtwórz jako następny'))}</span></button><button type="button" class="ci" data-a="qlast" data-id="${id}">${IC.que}<span>${esc(T('Dodaj na koniec kolejki'))}</span></button>${t && t.net ? `<button type="button" class="ci" data-a="nsite" data-id="${id}">${IC.out}<span>${esc(T('Otwórz na stronie Audius'))}</span></button>` : ''}</div><h4>${esc(T('Dodaj do listy'))}</h4>` + (lists.length ? `<div class="lls">${lists.map(l => `<button type="button" class="ci" data-a="putl" data-l="${l.id}" data-id="${id}">${IC.list}<span>${esc(l.name)}</span><small>${l.ids.length}</small></button>`).join('')}</div><div class="rowb"><button type="button" class="btn" data-a="newl" data-id="${id}">${esc(T('Nowa lista'))}</button></div>` : newForm(id))); }
  function addList(name, ids) { keep(ids); const l = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, ids }; lists.push(l); saveLists(); return l; }
  function lyrMark() {
    if (!lyr || !lyr.s.length) return; let i = -1; while (i + 1 < lyr.s.length && lyr.s[i + 1].t <= au.currentTime + 0.15) i++;
    if (i === lyr.i) return; lyr.i = i; const el = $('.lyr'); el.querySelectorAll('.on').forEach(x => x.classList.remove('on')); const c = el.children[i]; if (c) { c.classList.add('on'); el.scrollTo({ top: c.offsetTop - el.clientHeight / 2 + c.clientHeight / 2, behavior: 'smooth' }); }
  }
  /* zakładka „Ustawienia programu” w standardowym oknie ustawień (program na komputer) */
  function ownSettings() {
    if (window.PakerProgramSettings || !P.svcPlace) return;
    window.PakerProgramSettings = { mount: el => {
      el.innerHTML = `<label class="pset sel"><span>${esc(T('Otwieraj na start'))}</span><select data-pset="st">${START.map(k => `<option value="${k}" ${k === begin ? 'selected' : ''}>${esc(k === 'mine' ? T('Moja muzyka') : SV.find(s => s[0] === k)[1])}</option>`).join('')}</select></label>` + [...(P.setAdblock ? [['ad', 'Blokada reklam', info.adblock]] : []), ...(info.hasTray ? [['tr', 'Po zamknięciu okna graj dalej w zasobniku', info.tray]] : [])].map(([k, n, on]) => `<label class="chk pset"><input type="checkbox" data-pset="${k}" ${on ? 'checked' : ''}><span>${esc(T(n))}</span></label>`).join('');
      el.onchange = e => { const k = e.target.dataset.pset; if (k === 'st') { begin = e.target.value; store.set('start', begin); } else if (k === 'ad') P.setAdblock(e.target.checked); else if (k === 'tr') P.setTray(e.target.checked); };
    } };
  }
  function aboutDlg() { dialog(T('O programie'), `<div class="about"><img class="anim big" src="icon-anim.webp" alt=""><h2>${esc(NAME)}</h2><p>${esc(T('Wersja {v}', { v: info.version }))} · <a href="https://pakersoft.com/" target="_blank" rel="noopener">pakersoft.com</a> · GNU GPL v3</p><p class="src">${esc(T('Nazwy i ikony serwisów są znakami towarowymi ich właścicieli.'))}</p></div>`); }

  /* instrukcja „Jak to działa” (wspólna: pakersoft.com/pomoc) */
  function howDlg() {
    const t = T('Jak to działa'), g = { svc: 0, lst: 2, fav: 2, net: 4 }[tab] ?? 1;
    dialog(t, navigator.onLine ? `<iframe class="how" title="${esc(t)}" src="https://pakersoft.com/pomoc/?app=music&amp;embed=1&amp;g=${g}&amp;lang=${lang}&amp;theme=${document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'}"></iframe>` : `<p class="dtext">${esc(T('Do obejrzenia instrukcji potrzebny jest internet.'))}</p>`);
    if (navigator.onLine) $('#dlg .box').classList.add('howbox');
  }

  function setLib(l) { lib = l; index(); render(); if (!$('#dlg').hidden && $('.fl')) foldersDlg(); }
  let pend = null; const refocus = (a, k) => { const b = $(`.que [data-a=${a}][data-k="${k}"]:not(:disabled)`) || $(`.que [data-a=qgo][data-k="${k}"]`) || $('#dlg button'); if (b) b.focus(); };
  const act = {
    tab: d => { tab = d.k; store.set('tab', tab); sub = null; page = 0; q = ''; if (tab === 'net') netLoad(); render(); }, back: () => { sub = null; page = 0; q = ''; render(); }, pg: d => { page += +d.d; render(); },
    nre: () => { found.st = ''; render(); }, nsite: d => P.openUrl((byId.get(d.id) || {}).page || 'https://audius.co/'),
    video: () => P.video(), svc: d => openSvc(d.id), sback: () => P.svcNav('back'), sre: () => { site.failed = false; P.svcNav('reload'); services(); }, sout: () => { P.svcNav('browser'); }, alt: d => P.openService(d.id, d.h), about: aboutDlg, how: howDlg, close, folders: foldersDlg, eq: eqDlg, sleep: sleepDlg,
    wipe: async d => { const n = SV.find(s => s[0] === d.id)[1]; if (confirm(T('Usunąć z programu dane logowania: {s}?', { s: n })) && await P.clearService(d.id)) { if (now === d.id) { now = ''; site = {}; services(); } toast(T('Usunięto dane logowania: {s}', { s: n })); } },
    files: () => P.addFiles().then(ok => { if (ok) { lib.scanning = true; close(); if (tab === 'svc') tab = 'trk'; render(); } }),
    add: () => P.addFolder().then(ok => { if (ok) { lib.scanning = true; close(); if (tab === 'svc') tab = 'trk'; render(); } }), scan: () => { lib.scanning = true; P.rescan(); close(); render(); }, rmf: d => { lib.scanning = true; P.removeFolder(+d.i); },
    trk: d => playList(tracks().map(t => t.id), +d.i), grp: d => { const g = groups()[+d.i]; sub = { kind: tab, key: g.key, name: g.name }; page = 0; q = ''; render(); }, rec: d => playList([d.id], 0), more: () => { moreRecent = !moreRecent; render(); },
    fav: d => { keep([d.id]); if (!favs.delete(d.id)) favs.add(d.id); store.set('fav', [...favs]); render(); player(); },
    newl: d => newlDlg(d.id), addl: d => addlDlg(d.id), lyr: fullDlg, full: fullDlg, que: queDlg, prof: profile, mood: d => { const m = MOOD[+d.i]; setFx({ rate: m[1], hall: m[2] }); eqDlg(); },
    stat: d => statDlg(d.s), top: d => { const l = tops; close(); playList(l, +d.i); }, qnext: d => { qAdd(d.id, true); close(); toast(T('Zagra jako następny.')); }, qlast: d => { qAdd(d.id); close(); toast(T('Dodano do kolejki.')); },
    qgo: d => { if (+d.k === pos) return toggle(); pos = +d.k; start(); }, qup: d => { qMove(+d.k, +d.k - 1); refocus('qup', +d.k - 1); }, qdn: d => { qMove(+d.k, +d.k + 1); refocus('qdn', +d.k + 1); }, qrm: d => { qDrop(+d.k, 1); refocus('qrm', +d.k); }, qclr: () => qDrop(pos + 1, order.length),
    qlist: () => { const ids = [...new Set(order.slice(pos).map(i => queue[i]))]; newlDlg(); $('#nl').onsubmit = () => { pend = ids; }; }, lseek: d => { au.currentTime = +d.t; },
    putl: d => { keep([d.id]); const l = listOf(d.l); if (l && !l.ids.includes(d.id)) { l.ids.push(d.id); saveLists(); } close(); toast(T('Dodano do listy: {s}', { s: l.name })); },
    rml: d => { const l = listOf(sub.key); l.ids = l.ids.filter(i => i !== d.id); saveLists(); render(); },
    dell: () => { if (!confirm(T('Usunąć listę „{s}”?', { s: sub.name }))) return; lists = lists.filter(l => l.id !== sub.key); saveLists(); sub = null; page = 0; render(); },
    imp: async () => { const r = await P.importList(); if (!r) return; if (r.ids.length) addList(r.name, r.ids); render(); toast(T('Zaimportowano utwory: {n}. Pominięto: {m} (nie ma ich w dodanych folderach).', { n: r.ids.length, m: r.missing })); },
    exp: async () => { if (await P.exportList(sub.name, listOf(sub.key).ids)) toast(T('Zapisano.')); },
    play: toggle, prev: () => step(-1), next: () => step(1), shuf: () => { shuffle = !shuffle; store.set('shuffle', shuffle); if (queue.length) { mix(order[pos]); if (R) R.queue(order.map(i => queue[i]), pos); } player(); }, rep: () => { repeat = (repeat + 1) % 3; store.set('repeat', repeat); if (R) R.repeat(repeat); player(); },
    pre: d => { gains = PRE[+d.i][1].slice(); store.set('eq', gains); eqApply(); eqDlg(); }, slp: d => { sleep(+d.n); close(); },
    mini: () => { const on = document.documentElement.classList.toggle('mini'); P.mini(on); player(); if (!on) setTimeout(render, 150); },
  };
  document.addEventListener('click', e => { if (e.target.id === 'dlg') return close(); const b = e.target.closest('[data-a]'); if (b) act[b.dataset.a](b.dataset); });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'q') { q = t.value.trimStart(); page = 0; render(); if (tab === 'net') { clearTimeout(netT); netT = setTimeout(netLoad, 450); } } else if (t.id === 'vl') { au.volume = t.value / 100; if (tail) tail.volume = au.volume; store.set('vol', au.volume); }
    else if (t.id === 'sk' || t.id === 'fsk') { drag = true; $(t.id === 'sk' ? '#a' : '#fa').textContent = time(t.value / 1000 * (au.duration || 0)); } else if (t.dataset.eq) { gains[+t.dataset.eq] = +t.value; store.set('eq', gains); eqApply(); }
    else if (t.id === 'fxr') { setFx({ rate: +t.value }); t.nextElementSibling.textContent = pct(fx.rate); } else if (t.id === 'fxh') { setFx({ hall: +t.value }); t.nextElementSibling.textContent = pct(fx.hall); } else if (t.id === 'fxb') { blend = +t.value; store.set('blend', blend); t.nextElementSibling.textContent = secs(blend); }
  });
  document.addEventListener('submit', e => { e.preventDefault(); const n = $('#nln').value.trim(), id = e.target.dataset.id; if (!n) return; addList(n, pend || (id ? [id] : [])); if (pend) toast(T('Zapisano.')); pend = null; close(); render(); if (id) toast(T('Dodano do listy: {s}', { s: n })); });
  document.addEventListener('change', e => { if (e.target.id === 'fxk') setFx({ keep: e.target.checked }); if (e.target.id === 'fxn') setFx({ night: e.target.checked }); if (e.target.matches('[data-eq], #fxr, #fxh')) { const i = e.target.id || e.target.dataset.eq; eqDlg(); (document.getElementById(i) || $(`[data-eq="${i}"]`)).focus({ preventScroll: true }); } if (e.target.id === 'lvl') { level = e.target.checked; store.set('level', level); eqApply(); } if (e.target.id === 'sk' || e.target.id === 'fsk') { drag = false; if (isFinite(au.duration)) au.currentTime = e.target.value / 1000 * au.duration; } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#dlg').hidden) return close();
    const st = e.target.closest && e.target.closest('.st, .logo.big[role]');
    if (st && e.target === st && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return st.click(); }
    if (/INPUT|BUTTON|SELECT/.test(e.target.tagName) || !$('#dlg').hidden) return;
    if (e.key === ' ') { e.preventDefault(); toggle(); } else if (e.key === 'ArrowRight' && cur()) au.currentTime += 10; else if (e.key === 'ArrowLeft' && cur()) au.currentTime -= 10;
  });
  let rs; new ResizeObserver(() => { clearTimeout(rs); rs = setTimeout(() => { if (!document.documentElement.classList.contains('mini')) render(); }, 80); }).observe(document.body);
  P.on('lib', setLib); P.on('scan', p => { const c = $('#cnt'); if (c && tab !== 'svc') c.textContent = T('Skanowanie…') + ' ' + p.n + ' / ' + p.all; }); P.on('pause', () => au.pause());
  P.on('svc', s => {
    if (s.login) { dialog(SV.find(x => x[0] === s.id)[1], `<p class="dtext">${esc(T('Google nie pozwala logować się w oknie programu. Tutaj słuchasz bez konta, a ze swoim kontem w aplikacji YouTube Music albo w przeglądarce.'))}</p><div class="rowb"><button type="button" class="btn" data-a="sout">${esc(T('Otwórz'))}</button></div>`); return; }
    if (s.id !== now) return; const was = JSON.stringify([site.back, site.failed]); site = s; if (tab === 'svc' && JSON.stringify([s.back, s.failed]) !== was) services();
  });
  if (P.svcPlace) { let w = 0; const later = () => { if (!w) w = requestAnimationFrame(() => { w = 0; place(); }); }; addEventListener('resize', later); new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] }); }
  P.on('cmd', c => { if (['play', 'prev', 'next'].includes(c)) act[c](); }); P.on('info', i => { info = i; if (tab === 'svc') services(); });
  // Androidowy odtwarzacz sam przechodzi do następnego utworu, także gdy okno jest zamknięte; tu tylko nadążamy.
  function follow(s) {
    if (s.ids && s.ids.length && String(s.ids) !== String(order.map(i => queue[i]))) { queue = s.ids; order = queue.map((_, i) => i); pos = -1; }
    if (s.i >= 0 && s.i < order.length && s.i !== pos) { pos = s.i; if (cur()) started(cur()); }
  }
  if (R) { P.on('state', s => { au.sync(s); follow(s); if (s.fmt) quality(s.fmt); }); P.on('perr', failed); }
  // przycisk „wstecz” w telefonie: zamknij okno, wróć z albumu, a dopiero potem wyjdź
  window.pakerBack = () => { if (!$('#dlg').hidden) { close(); return true; } if (sub) { act.back(); return true; } if (tab === 'svc' && now && site.back) { P.svcNav('back'); return true; } return false; };
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.logo')) { const sv = e.target.closest('[data-a=svc]'), alt = P.iconAlt && sv && P.iconAlt(sv.dataset.id); if (alt && e.target.src !== alt) { e.target.src = alt; return; } e.target.closest('.logo').classList.remove('img'); e.target.remove(); } }, true);
  index(); if (R && net.size) R.net([...net.values()]);
  frame(); player(); render();
  /* z menu przy filmach: konkretny serwis albo moja muzyka */
  const ask0 = location.hash.slice(1), goTo = id => { if (id === 'mine') act.tab({ k: 'trk' }); else if (SV.some(s => s[0] === id)) { act.tab({ k: 'svc' }); openSvc(id); } };
  if (ask0) { history.replaceState(null, '', location.pathname); }
  P.on('open', goTo);
  if (window.pakerMoved) setTimeout(() => toast(T('Przeniesiono listy i ulubione z programu Cała Twoja Muzyka.')), 1200);
  P.info().then(i => { info = i; ownSettings(); render(); if (ask0) goTo(ask0); else if (P.svcPlace && begin !== 'mine' && i.services[begin] === 'app') openSvc(begin); }); P.lib().then(l => { setLib(l); if (R) { fxApply(); R.state(); } });
  // Stan DRM jest znany dopiero po przygotowaniu Widevine, więc serwisy odświeżają się także po powrocie do okna.
  addEventListener('focus', () => P.info().then(i => { if (JSON.stringify(i) !== JSON.stringify(info)) { info = i; if (tab === 'svc') services(); } }));
})();
