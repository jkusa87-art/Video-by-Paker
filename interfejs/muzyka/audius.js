/* Cała Twoja Muzyka by Paker — Audius: otwarty serwis z muzyką niezależnych wykonawców, bez konta i bez klucza.
   Utwory z internetu mają identyfikator „x” + numer z Audius i trafiają do tej samej kolejki co pliki. Na Androidzie gra je MusicService. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.PakerAudius = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const API = 'https://api.audius.co/v1/tracks/', APP = 'app_name=PakerMusic', ID = /^[A-Za-z0-9]{3,16}$/;
  const is = id => typeof id === 'string' && id[0] === 'x' && ID.test(id.slice(1));
  const text = s => (typeof s === 'string' ? s.trim().slice(0, 300) : ''), https = s => (typeof s === 'string' && /^https:\/\/[^\s"'<>]+$/.test(s) ? s : '');
  const url = id => API + id.slice(1) + '/stream?' + APP;
  /* Pomijamy utwory płatne, ukryte i usunięte: bez konta i tak by nie zagrały. */
  function track(r) {
    if (!r || !ID.test(r.id) || !text(r.title) || r.is_streamable === false || r.is_stream_gated || r.is_delete || r.is_unlisted || (r.access && r.access.stream === false)) return null;
    const u = r.user || {}, a = r.artwork || {}, artist = text(u.name) || text(u.handle);
    return { id: 'x' + r.id, title: text(r.title), artist, aartist: artist, album: '', no: 0, disc: 0, year: 0, dur: Math.max(0, Math.round(+r.duration || 0)), gain: 0, path: '', net: 1,
      cover: https(a['480x480']) || https(a['150x150']), page: typeof r.permalink === 'string' && /^\/[^\s"'<>/][^\s"'<>]*$/.test(r.permalink) ? 'https://audius.co' + r.permalink : 'https://audius.co/' };
  }
  const read = o => { const seen = new Set(); return (o && Array.isArray(o.data) ? o.data : []).map(track).filter(t => t && !seen.has(t.id) && seen.add(t.id)).slice(0, 100); };
  /* Bez zapytania: utwory popularne w tej chwili. */
  async function list(q) {
    const c = new AbortController(), stop = setTimeout(() => c.abort(), 15000);
    try {
      const r = await fetch(API + (q ? 'search?query=' + encodeURIComponent(q) + '&limit=50&' : 'trending?limit=50&') + APP, { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error('Audius ' + r.status); return read(await r.json());
    } finally { clearTimeout(stop); }
  }
  return { is, url, read, list };
});
