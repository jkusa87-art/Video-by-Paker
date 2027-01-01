'use strict';
/* Tagi i teksty piosenek: czyste funkcje wspólne dla komputera, przeglądarki i Androida. */
const str = v => (typeof v === 'string' ? v.replace(/\0/g, '').trim().slice(0, 300) : '');
/* Wyrównanie głośności z tagów ReplayGain (dB), ograniczone tak, żeby szczyt nagrania nie został przesterowany. */
function gainOf(m) {
  const g = m.gain, p = m.peak;
  if (!Number.isFinite(g)) return 0;
  return Math.round(Math.max(-24, Math.min(g, p > 0 ? -20 * Math.log10(p) : 0, 12)) * 100) / 100;
}
/* Teksty: LRC ze znacznikami czasu albo zwykły tekst. Stare pliki bywają w Windows-1250. */
function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1250').decode(b); }
}
function parseLrc(s) {
  const sync = [], plain = []; let off = 0;
  for (const raw of String(s).split(/\r?\n/)) {
    const o = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(raw); if (o) { off = +o[1] / 1000; continue; }
    if (/^\s*\[(ar|ti|al|au|by|re|ve|length|la|#):?[^\]]*\]\s*$/i.test(raw)) continue;
    const m = /^\s*((?:\[\d+:\d{1,2}(?:[.:]\d{1,3})?\]\s*)+)(.*)$/.exec(raw), x = (m ? m[2] : raw).replace(/<\d+:\d{1,2}(?:[.:]\d{1,3})?>/g, '').trim();
    if (m) for (const k of m[1].matchAll(/\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)) sync.push({ t: Math.max(0, +k[1] * 60 + +k[2] + (k[3] ? +('0.' + k[3]) : 0) - off), x });
    plain.push(x);
  }
  return sync.length ? { sync: sync.sort((a, b) => a.t - b.t).slice(0, 5000) } : { text: plain.join('\n').trim().slice(0, 100000) };
}
/* Słowa z tagów: najpierw te ze znacznikami czasu, potem zwykły tekst. */
function lyricsOf(list) {
  for (const y of list || []) if (y.sync && y.sync.length) return { sync: y.sync.map(k => ({ t: k.t, x: str(k.x) })) };
  for (const y of list || []) { const r = parseLrc(y.text || ''); if (r.sync || r.text) return r; }
  return null;
}
/* Pola utworu z tagów; okładka jest osobno, bo każda wersja trzyma ją gdzie indziej. */
function fill(t, m) {
  t.title = str(m.title) || t.title; t.artist = str(m.artist); t.album = str(m.album); t.aartist = str(m.albumArtist) || t.artist;
  t.no = m.track; t.disc = m.disc; t.year = m.year; t.dur = Math.round(m.duration); t.gain = gainOf(m);
  const p = m.picture; return p && p.data.length < 12e6 && /^image\/(jpe?g|png|webp)$/i.test(p.type) ? p : null;
}
const READ = 2; // numer czytnika tagów: po zmianie każdy plik jest czytany jeszcze raz
/* Co jest w pliku: krótka nazwa formatu i jakość, do pokazania przy utworze. */
function qualityOf(f) {
  const c = String(f && f.codec || ''), n = [[/flac/i, 'FLAC'], [/alac/i, 'ALAC'], [/mp3/i, 'MP3'], [/^aac/i, 'AAC'], [/opus/i, 'Opus'], [/vorbis/i, 'Ogg Vorbis'], [/wav/i, 'WAV']].find(x => x[0].test(c)); if (!n) return null;
  const lossless = ['FLAC', 'ALAC', 'WAV'].includes(n[1]), num = v => (Number.isFinite(v) && v > 0 ? v : 0);
  return { codec: n[1], lossless, bits: num(f.bits), rate: num(f.rate), kbps: lossless ? 0 : Math.round(num(f.bitrate) / 1000) };
}
module.exports = { READ, qualityOf, str, gainOf, decode, parseLrc, lyricsOf, fill };
