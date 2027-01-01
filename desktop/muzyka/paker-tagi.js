/* Tagi plików muzycznych by Paker: napisane od zera według opisów ID3v1/ID3v2.2–2.4, APEv2, Lyrics3, MPEG audio, ADTS,
   RFC 9639 (FLAC), RFC 3533 i 7845 (Ogg, Opus), Vorbis I, Speex, ISO 14496-12/14 (MP4) i RIFF/RF64 (pakersoft.com).
   Użycie: PakerTagi.czytaj(rozmiar, async (od, ile) => Uint8Array, { okladka: true }) albo PakerTagi.zPliku(File, { okladka: true })
   Wynik: { title, artist, album, albumArtist, track, disc, year, gain, peak, lyrics: [{ sync: [{ t, x }] } | { text }],
     picture: { type, data } | null, codec, bits, rate, bitrate, duration }; czego nie ma w pliku, jest puste, 0 albo null.
   Format rozpoznajemy po zawartości, nie po nazwie. Uszkodzony plik oddaje tyle, ile się dało odczytać. */
var PakerTagi = (function () {
  'use strict';
  const OKNO = 65536, NAJW = 48e6;
  const lacz = l => { let n = 0; for (const a of l) n += a.length; const w = new Uint8Array(n); n = 0; for (const a of l) { w.set(a, n); n += a.length; } return w; };
  const znaki = (b, p, n) => { let s = ''; for (let i = p; i < p + n && i < b.length; i++) s += String.fromCharCode(b[i]); return s; };
  const b16 = (b, p) => b[p] << 8 | b[p + 1], b24 = (b, p) => b[p] << 16 | b[p + 1] << 8 | b[p + 2], b32 = (b, p) => b24(b, p) * 256 + b[p + 3];
  const l16 = (b, p) => b[p] | b[p + 1] << 8, l32 = (b, p) => l16(b, p) + l16(b, p + 2) * 65536;
  const b64 = (b, p) => b32(b, p) * 4294967296 + b32(b, p + 4), l64 = (b, p) => l32(b, p) + l32(b, p + 4) * 4294967296;
  const po7 = (b, p) => (b[p] & 127) * 2097152 + ((b[p + 1] & 127) << 14 | (b[p + 2] & 127) << 7 | b[p + 3] & 127);

  // ---- tekst ----
  const dek = {}, tekst = (b, k) => (dek[k] || (dek[k] = new TextDecoder(k))).decode(b);
  const utf8 = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return tekst(b, 'windows-1252'); } };
  function utf16(b) {
    if (b[0] === 0xff && b[1] === 0xfe) return tekst(b.subarray(2), 'utf-16le');
    if (b[0] === 0xfe && b[1] === 0xff) return tekst(b.subarray(2), 'utf-16be');
    let be = 0, le = 0; for (let i = 0; i + 1 < b.length && i < 200; i += 2) { if (!b[i]) be++; if (!b[i + 1]) le++; }
    return tekst(b, be > le ? 'utf-16be' : 'utf-16le');
  }
  const liczba = s => { const m = /^\s*(\d{1,6})/.exec(s || ''); return m ? +m[1] : 0; };
  const rok = s => { const m = /(?:^|\D)(\d{4})(?!\d)/.exec(s || '') || /^\s*(\d{4})/.exec(s || ''); return m ? +m[1] : 0; };
  const ulamek = s => { const m = /[-+]?\d*[.,]?\d+/.exec(s || ''); return m ? parseFloat(m[0].replace(',', '.')) : NaN; };
  function rodzaj(b) {
    if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
    if (b32(b, 0) === 0x89504e47) return 'image/png';
    if (znaki(b, 0, 4) === 'RIFF' && znaki(b, 8, 4) === 'WEBP') return 'image/webp';
    if (znaki(b, 0, 3) === 'GIF') return 'image/gif';
    return '';
  }

  // ---- zbieranie: to samo pole z kilku miejsc pliku, wygrywa źródło o mniejszym numerze, w nim pierwsza wartość ----
  const ZR = { ape: 1, vorbis: 2, id3: 3, mp4: 4, riff: 5, lame: 6, id3v1: 7 };
  // Nazwy pól z APE, Vorbis, TXXX i iTunes po zamianie na małe litery i bez odstępów
  const POLA = {
    title: 'title', artist: 'artist', artists: 'artists', album: 'album', albumartist: 'albumArtist', albumartists: 'albumArtist', track: 'track', tracknumber: 'track', disc: 'disc', discnumber: 'disc', disk: 'disc',
    date: 'date', year: 'year', lyrics: 'text', unsyncedlyrics: 'text', syncedlyrics: 'text', replaygaintrackgain: 'gain', replaygaintrackpeak: 'peak', r128trackgain: 'r128', discogsalbumartists: 'albumArtist2', discogsreleased: 'date2'
  };
  function zbior(opcje) {
    const pola = {}, sync = [];
    return {
      opcje, pola, sync, info: { codec: '', bits: 0, rate: 0, bitrate: 0, duration: 0 }, ramka: 0,
      daj(zr, pole, w) { if (w === '' || w === undefined || w === null) return; const p = pola[pole] || (pola[pole] = {}); (p[zr] || (p[zr] = [])).push(w); },
      nazwa(zr, n, w) { const p = POLA[n.toLowerCase().replace(/[\s_-]/g, '')]; if (p) this.daj(zr, p, p === 'text' ? w.replace(/^[a-z]{3}\|[^|\n]{0,80}\|/i, '') : w); }, // „eng||tekst”: zapis z Mp3tag
      obraz(zr, b, typ) { if (this.opcje.okladka && b.length > 16) { const t = rodzaj(b) || typ; if (t) this.daj(zr, 'picture', { type: t, data: b }); } },
      wynik() {
        const pierwsze = (p, dobre) => { const z = pola[p] || {}; for (const k of Object.keys(z).sort((a, b) => a - b)) for (const w of z[k]) { const x = dobre ? dobre(w) : w; if (x) return x; } return null; };
        const napis = p => pierwsze(p, w => String(w).replace(/\0/g, '').trim()) || '', ar = (Object.values(pola.artists || {})[0] || []).map(x => x.trim()).filter(Boolean);
        const zysk = pierwsze('gain', w => { const x = ulamek(w); return Number.isFinite(x) ? { x } : null; }), r128 = pierwsze('r128', w => /^\s*[-+]?\d+\s*$/.test(w) ? { x: +w / 256 + 5 } : null);
        const lyrics = [...sync, ...Object.keys(pola.text || {}).sort((a, b) => a - b).reduce((a, k) => a.concat(pola.text[k]), []).map(w => ({ text: w.replace(/\0/g, '') })).filter(x => x.text.trim())];
        const i = this.info, zero = x => (Number.isFinite(x) && x > 0 ? x : 0);
        return {
          title: napis('title'), artist: napis('artist') || (ar.length > 1 ? ar.slice(0, -1).join(', ') + ' & ' + ar[ar.length - 1] : ar[0] || ''), album: napis('album'), albumArtist: napis('albumArtist') || napis('albumArtist2'),
          track: pierwsze('track', liczba) || 0, disc: pierwsze('disc', liczba) || 0, year: pierwsze('date', rok) || pierwsze('year', rok) || pierwsze('date2', rok) || 0,
          gain: zysk ? zysk.x : r128 ? r128.x : null, peak: pierwsze('peak', w => zero(ulamek(w))) || 0, lyrics, picture: pierwsze('picture'),
          codec: i.codec, bits: zero(i.bits), rate: zero(i.rate), bitrate: zero(i.bitrate), duration: zero(i.duration)
        };
      }
    };
  }

  // ---- czytanie po kawałku, z jednym oknem w pamięci ----
  function zrodlo(rozmiar, daj) {
    let od = 0, okno = new Uint8Array(0);
    return {
      rozmiar,
      async wez(p, n) {
        if (p < 0 || p >= rozmiar || n <= 0) return new Uint8Array(0);
        n = Math.min(n, rozmiar - p); if (n > NAJW) throw new Error('tagi: za duży blok');
        if (p < od || p + n > od + okno.length) { const x = await daj(p, Math.min(Math.max(n, OKNO), rozmiar - p)); if (x.length < n && p + x.length < rozmiar && !x.length) throw new Error('tagi: błąd odczytu'); od = p; okno = x; }
        return okno.subarray(p - od, p - od + n);
      }
    };
  }

  // ---- ID3v2 ----
  const bezSync = b => { const w = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) { w[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0) i++; } return w.slice(0, n); };
  async function rozpakuj(b) { // ramka spakowana zlib; bez tej funkcji w przeglądarce ramkę pomijamy
    const s = new DecompressionStream('deflate'), w = s.writable.getWriter(); w.write(b).catch(() => {}); w.close().catch(() => {});
    const r = s.readable.getReader(), l = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) return lacz(l); if ((n += value.length) > NAJW) throw new Error('tagi: za duży blok'); l.push(value); }
  }
  const koniec = (b, p, k) => { if (k === 1 || k === 2) { for (let i = p; i + 1 < b.length; i += 2) if (!b[i] && !b[i + 1]) return [i, i + 2]; } else for (let i = p; i < b.length; i++) if (!b[i]) return [i, i + 1]; return [b.length, b.length]; };
  const wKodzie = (b, k) => (k === 1 || k === 2 ? k === 2 && !(b[0] > 0xfd && b[1] > 0xfd) ? tekst(b, 'utf-16be') : utf16(b) : k === 3 ? utf8(b) : tekst(b, 'windows-1252'));
  const SKROTY = { TT2: 'TIT2', TP1: 'TPE1', TP2: 'TPE2', TAL: 'TALB', TRK: 'TRCK', TPA: 'TPOS', TYE: 'TYER', TXX: 'TXXX', ULT: 'USLT', SLT: 'SYLT', PIC: 'APIC' };
  const RAMKI = { TIT2: 'title', TPE1: 'artist', TPE2: 'albumArtist', TALB: 'album', TRCK: 'track', TPOS: 'disc', TYER: 'year', TDRC: 'date', TDRL: 'date2', TXXX: '', USLT: '', SYLT: '', APIC: '' };
  const toId = (b, p, n) => { for (let i = p; i < p + n; i++) if (!(b[i] >= 65 && b[i] <= 90 || b[i] >= 97 && b[i] <= 122 || b[i] >= 48 && b[i] <= 57)) return false; return p + n <= b.length; };
  function ramka(z, id, b, v) {
    if (!b.length) return;
    const k = b[0];
    if (RAMKI[id]) { const [a, c] = koniec(b, 1, k); let t = wKodzie(b.subarray(1, a), k); if (!t.trim() && c < b.length) t = wKodzie(b.subarray(c, koniec(b, c, k)[0]), k); z.daj(ZR.id3, RAMKI[id], t); return; }
    if (id === 'TXXX') {
      const [a, c] = koniec(b, 1, k), n = wKodzie(b.subarray(1, a), k);
      for (let p = c; p < b.length;) { const [e, d] = koniec(b, p, k); z.nazwa(ZR.id3, n, wKodzie(b.subarray(p, e), k)); p = d; }
    } else if (id === 'USLT') { const [, c] = koniec(b, 4, k); z.daj(ZR.id3, 'text', wKodzie(b.subarray(c), k).replace(/\0+$/, '').replace(/\r\n?/g, '\n')); }
    else if (id === 'SYLT') {
      if (b[5] > 2) return; // akordy, zdarzenia itp., nie słowa
      const l = []; let [, p] = koniec(b, 6, k);
      while (p < b.length) { const [a, c] = koniec(b, p, k); if (c + 4 > b.length) break; l.push({ t: b32(b, c) / 1000, x: wKodzie(b.subarray(p, a), k).replace(/[\r\n]+/g, ' ').trim() }); p = c + 4; }
      if (l.length) z.sync.push({ sync: l, klatki: b[4] === 1 });
    } else if (id === 'APIC') {
      let typ, p; if (v === 2) { typ = 'image/' + znaki(b, 1, 3).toLowerCase(); p = 4; } else { const a = koniec(b, 1, 0); typ = znaki(b, 1, a[0] - 1).toLowerCase(); p = a[1]; }
      if (typ.indexOf('/') < 0) typ = 'image/' + typ; if (typ === 'image/-->') return; // sam adres w internecie
      const d = koniec(b, p + 1, k)[1]; let o = b.subarray(d); if (!rodzaj(o)) { const o2 = b.subarray(koniec(b, p + 1, 0)[1]); if (rodzaj(o2)) o = o2; } // zły zapis opisu
      z.obraz(ZR.id3, o.slice(), typ);
    }
  }
  async function id3v2(z, r, p) { // zwraca miejsce za tagiem albo p, gdy tagu nie ma
    const n = await r.wez(p, 10); if (n.length < 10 || znaki(n, 0, 3) !== 'ID3' || n[3] === 255 || (n[6] | n[7] | n[8] | n[9]) & 128) return p;
    const v = n[3], f = n[5], dl = po7(n, 6), za = p + 10 + dl + (v === 4 && f & 16 ? 10 : 0);
    if (v < 2 || v > 4 || v === 2 && f & 64) return za;
    let b = (await r.wez(p + 10, dl)).slice(); if (f & 128 && v < 4) b = bezSync(b);
    let q = 0; if (v === 3 && f & 64) q = 4 + b32(b, 0); else if (v === 4 && f & 64) q = po7(b, 0);
    if (q > b.length || !toId(b, q, 3) && toId(b, 0, 4)) q = 0;
    const g = v === 2 ? 6 : 10;
    while (q + g < b.length) {
      let id = znaki(b, q, v === 2 ? 3 : 4); if (!toId(b, q, 3)) break;
      let d = v === 2 ? b24(b, q + 3) : b32(b, q + 4);
      if (v === 4 && d > 127) { // niektóre programy zapisują tu zwykłą liczbę
        const s = po7(b, q + 4), dobrze = e => e === b.length || e < b.length && (b[e] === 0 || toId(b, e, 4));
        if (!((b[q + 4] | b[q + 5] | b[q + 6] | b[q + 7]) & 128) && (dobrze(q + 10 + s) || !dobrze(q + 10 + d))) d = s;
      }
      const f2 = v === 2 ? 0 : b[q + 9]; let t = b.subarray(q + g, Math.min(b.length, q + g + d)); q += g + d;
      id = SKROTY[id.slice(0, 3)] && (v === 2 || id[3] === '\0' || id[3] === ' ') ? SKROTY[id.slice(0, 3)] : id;
      if (!(id in RAMKI) || id === 'APIC' && !z.opcje.okladka) continue;
      try {
        if (v === 3) { if (f2 & 64) continue; let o = 0; if (f2 & 128) o += 4; if (f2 & 32) o++; t = t.subarray(o); if (f2 & 128) t = await rozpakuj(t); }
        if (v === 4) { if (f2 & 4) continue; let o = 0; if (f2 & 64) o++; if (f2 & 1) o += 4; t = t.subarray(o); if (f2 & 2 || f & 128) t = bezSync(t); if (f2 & 8) t = await rozpakuj(t); }
        ramka(z, id, t, v);
      } catch { /* zepsuta ramka nie psuje pozostałych */ }
    }
    return za;
  }

  // ---- tagi na końcu pliku: ID3v1, Lyrics3, APE; zwraca miejsce, w którym kończy się dźwięk ----
  function ape(z, b, ile) {
    for (let p = 0, i = 0; i < ile && p + 9 < b.length; i++) {
      const d = l32(b, p), f = l32(b, p + 4), e = koniec(b, p + 8, 0)[0], n = znaki(b, p + 8, e - p - 8), w = b.subarray(e + 1, e + 1 + d); p = e + 1 + d;
      if ((f >>> 1 & 3) === 1) { if (/^cover art/i.test(n)) { const o = koniec(w, 0, 0)[1]; z.obraz(ZR.ape, w.slice(rodzaj(w) ? 0 : o), ''); } }
      else for (const x of utf8(w).split('\0')) z.nazwa(ZR.ape, n, x);
    }
  }
  async function ogon(z, r, od) {
    let k = r.rozmiar, b = await r.wez(k - 128, 128);
    if (k - 128 >= od && znaki(b, 0, 3) === 'TAG') {
      const t = (p, n) => tekst(b.subarray(p, p + n), 'windows-1252').split('\0')[0].trim();
      z.daj(ZR.id3v1, 'title', t(3, 30)); z.daj(ZR.id3v1, 'artist', t(33, 30)); z.daj(ZR.id3v1, 'album', t(63, 30)); z.daj(ZR.id3v1, 'year', t(93, 4)); if (!b[125] && b[126]) z.daj(ZR.id3v1, 'track', String(b[126]));
      k -= 128;
    }
    for (let i = 0; i < 3 && k - 32 >= od; i++) {
      b = await r.wez(k - 32, 32);
      if (znaki(b, 0, 8) === 'APETAGEX') { const d = l32(b, 12), ile = l32(b, 16); if (d < 32 || k - d < od || d > NAJW) break; ape(z, await r.wez(k - d, d - 32), ile); k -= d; if (k - 32 >= od && znaki(await r.wez(k - 32, 8), 0, 8) === 'APETAGEX') k -= 32; }
      else if (znaki(b, 23, 9) === 'LYRICS200') {
        const d = +znaki(b, 17, 6), s = k - 15 - d; if (!(d > 0) || s < od) break; const c = await r.wez(s, d); k = s;
        for (let p = 11; p + 8 <= c.length;) { const n = +znaki(c, p + 3, 5); if (!(n >= 0)) break; if (znaki(c, p, 3) === 'LYR') z.daj(ZR.id3v1, 'text', utf8(c.subarray(p + 8, p + 8 + n))); p += 8 + n; }
      } else if (znaki(b, 22, 10) === '3DI\x04\0' || znaki(b, 22, 3) === '3DI') { const d = po7(b, 28) + 20; if (k - d < od) break; await id3v2(z, r, k - d); k -= d; }
      else break;
    }
    return k;
  }

  // ---- MPEG (MP3) i ADTS (AAC) ----
  const KB = [[0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
  const HZ = [44100, 48000, 32000], HZA = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  function naglowek(b, p) {
    if (b[p] !== 0xff || (b[p + 1] & 0xe0) !== 0xe0 || p + 7 > b.length) return null;
    const w = b[p + 1] >> 3 & 3, l = 4 - (b[p + 1] >> 1 & 3);
    if (l === 4) { // warstwa 0: ADTS
      if ((b[p + 1] & 0xf0) !== 0xf0) return null; const s = b[p + 2] >> 2 & 15, d = (b[p + 3] & 3) << 11 | b[p + 4] << 3 | b[p + 5] >> 5; if (s > 12 || d < 7) return null;
      return { aac: 1, klucz: 'a' + s + (b[p + 1] & 8), hz: HZA[s], dl: d, probki: 1024 * ((b[p + 6] & 3) + 1), kbps: 0 };
    }
    const k = b[p + 2] >> 4, h = b[p + 2] >> 2 & 3; if (w === 1 || !k || k === 15 || h === 3 || (b[p + 3] & 3) === 2) return null;
    const hz = HZ[h] >> (w === 3 ? 0 : w === 2 ? 1 : 2), kbps = KB[w === 3 ? l - 1 : l === 1 ? 3 : 4][k], probki = l === 1 ? 384 : l === 2 || w === 3 ? 1152 : 576, wyp = b[p + 2] >> 1 & 1;
    return { warstwa: l, klucz: 'm' + w + l + h, hz, kbps, probki, mono: b[p + 3] >> 6 === 3, v1: w === 3, dl: l === 1 ? (Math.floor(12000 * kbps / hz) + wyp) * 4 : Math.floor(probki * 125 * kbps / hz) + wyp };
  }
  // Pierwsza prawdziwa ramka: za nią musi stać następna taka sama (albo koniec dźwięku)
  function szukaj(b, p, doKonca) {
    for (; p + 7 <= b.length; p++) {
      const n = naglowek(b, p); if (!n) continue; let q = p, i = 0;
      for (; i < 3; i++) { const m = naglowek(b, q); if (!m || m.klucz !== n.klucz) break; q += m.dl; if (q + 7 > b.length) { if (n.aac ? i > 1 || doKonca && q === b.length : doKonca || i) i = 3; break; } }
      if (i >= 3) return { p, n };
    }
    return null;
  }
  function licz(b, p, klucz) { let ramek = 0, bajtow = 0, kb = new Set(); for (;;) { const n = naglowek(b, p); if (!n || n.klucz !== klucz) break; if (p + n.dl > b.length) break; ramek++; bajtow += n.dl; kb.add(n.kbps); p += n.dl; } return { ramek, bajtow, kb }; }
  const srednia = (spis, plik, sek, kbps) => [spis * 8 / sek, plik * 8 / sek].find(x => x >= 8000 && x <= 450000) || kbps * 1000; // spis bywa zły, gdy plik był przycinany
  async function mpeg(z, r, od, kon) {
    let p = od, t = null, b;
    for (let i = 0; i < 16 && !t && p < kon; i++) { b = await r.wez(p, Math.min(OKNO * 2, kon - p)); t = szukaj(b, 0, p + b.length >= kon); if (t) p += t.p; else p += Math.max(1, b.length - 8192); }
    if (!t) return false;
    const n = t.n, I = z.info; I.rate = n.hz; I.codec = n.aac ? 'AAC' : n.warstwa === 3 ? 'MP3' : 'MP' + n.warstwa; z.ramka = n.probki / n.hz;
    b = await r.wez(p, Math.min(OKNO * 2, kon - p)); const dl = kon - p;
    if (!n.aac) {
      const s = 4 + (n.v1 ? n.mono ? 17 : 32 : n.mono ? 9 : 17);
      for (const o of [s, s + 2]) {
        const m = znaki(b, o, 4); if (m !== 'Xing' && m !== 'Info') continue;
        const f = b[o + 7]; let q = o + 8, ramek = 0, bajtow = 0; if (f & 1) { ramek = b32(b, q); q += 4; } if (f & 2) { bajtow = b32(b, q); q += 4; } if (f & 4) q += 100; if (f & 8) q += 4;
        if (/^(LAME|Lavf|Lavc|GOGO|L3\.9)/.test(znaki(b, q, 4)) && q + 17 < b.length) {
          const g = b16(b, q + 15), szczyt = b32(b, q + 11) / 8388608; if (g >> 13 === 1 && (g >> 10 & 7)) { z.daj(ZR.lame, 'gain', String((g & 512 ? -1 : 1) * (g & 511) / 10)); if (szczyt > 0 && szczyt < 8) z.daj(ZR.lame, 'peak', String(szczyt)); }
        }
        if (!ramek) break;
        I.duration = ramek * n.probki / n.hz; const nast = naglowek(b, n.dl);
        I.bitrate = m === 'Info' && nast && nast.klucz === n.klucz ? nast.kbps * 1000 : srednia(bajtow, dl, I.duration, n.kbps); return true;
      }
      if (znaki(b, 36, 4) === 'VBRI') { const bajtow = b32(b, 46), ramek = b32(b, 50); if (ramek) { I.duration = ramek * n.probki / n.hz; I.bitrate = srednia(bajtow, dl, I.duration, n.kbps); return true; } }
    }
    // Bez spisu ramek: mały plik liczymy w całości, z dużego bierzemy próbki z czterech miejsc
    const suma = licz(b, 0, n.klucz);
    if (dl > b.length) for (const u of dl < 4e6 ? Array.from({ length: Math.ceil(dl / OKNO) - 2 }, (_, i) => (i + 2) * OKNO) : [dl >> 2, dl >> 1, Math.floor(dl * 0.75)]) {
      const c = await r.wez(p + u, Math.min(OKNO, dl - u)), x = szukaj(c, 0, true); if (!x || x.n.klucz !== n.klucz) continue; const y = licz(c, x.p, n.klucz); suma.ramek += y.ramek; suma.bajtow += y.bajtow; for (const k of y.kb) suma.kb.add(k);
    }
    if (!suma.ramek) { I.bitrate = n.kbps * 1000; return true; }
    I.bitrate = !n.aac && suma.kb.size === 1 ? n.kbps * 1000 : suma.bajtow * 8 * n.hz / (suma.ramek * n.probki); I.duration = dl * 8 / I.bitrate; return true;
  }

  // ---- komentarze Vorbis i FLAC ----
  function zBase64(s) { const t = atob(s.replace(/[^A-Za-z0-9+/]/g, '')), w = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) w[i] = t.charCodeAt(i); return w; }
  function komentarze(z, b, p) {
    p += 4 + l32(b, p); const ile = l32(b, p); p += 4; let stara = null;
    for (let i = 0; i < ile && p + 4 <= b.length; i++) {
      const d = l32(b, p), w = b.subarray(p + 4, p + 4 + d); p += 4 + d; const r = w.indexOf(61); if (r < 1) continue;
      const n = znaki(w, 0, r).toUpperCase();
      if (n === 'METADATA_BLOCK_PICTURE' || n === 'COVERART') { if (z.opcje.okladka) try { const o = zBase64(znaki2(w, r + 1)); if (n === 'COVERART') stara = o; else obrazFlac(z, o); } catch { /* zła okładka */ } }
      else z.nazwa(ZR.vorbis, n, utf8(w.subarray(r + 1)));
    }
    if (stara) z.obraz(ZR.vorbis, stara, '');
  }
  const znaki2 = (b, p) => tekst(b.subarray(p), 'windows-1252');
  function obrazFlac(z, b) { let p = 4, d = b32(b, p); const typ = znaki(b, p + 4, d).toLowerCase(); p += 4 + d; p += 4 + b32(b, p) + 16; d = b32(b, p); z.obraz(ZR.vorbis, b.slice(p + 4, p + 4 + d), typ); }
  function streaminfo(z, b, p) { const I = z.info, hz = b[p + 10] << 12 | b[p + 11] << 4 | b[p + 12] >> 4, n = (b[p + 13] & 15) * 4294967296 + b32(b, p + 14); if (b.length < p + 18 || !hz) return; I.codec = 'FLAC'; I.rate = hz; I.bits = ((b[p + 12] & 1) << 4 | b[p + 13] >> 4) + 1; I.duration = n / hz; }
  async function flac(z, r, p, kon) {
    const od = p; z.info.codec = 'FLAC'; p += 4;
    for (let i = 0; i < 1000 && p + 4 <= kon; i++) {
      const n = await r.wez(p, 4), typ = n[0] & 127, ost = n[0] & 128, d = b24(n, 1); p += 4; if (typ === 127) break;
      try {
        if (typ === 0) streaminfo(z, await r.wez(p, d), 0); else if (typ === 4) komentarze(z, await r.wez(p, d), 0); else if (typ === 6 && z.opcje.okladka) obrazFlac(z, await r.wez(p, d));
      } catch { /* zepsuty blok */ }
      p += d; if (ost) break;
    }
    if (z.info.duration) z.info.bitrate = (kon - od) * 8 / z.info.duration;
  }

  // ---- Ogg ----
  function poczatek(z, b) { // pierwszy pakiet strumienia: jaki to dźwięk
    const I = z.info, s = znaki(b, 0, 8);
    if (s.slice(0, 7) === '\x01vorbis') { I.codec = 'Ogg Vorbis'; I.rate = l32(b, 12); const sr = l32(b, 20); I.bitrate = sr < 2147483648 ? sr : 0; return { hz: I.rate, kom: 7 }; }
    if (s === 'OpusHead') { I.codec = 'Opus'; I.rate = l32(b, 12); return { hz: 48000, kom: 8, pomin: l16(b, 10) }; }
    if (s === 'Speex   ') { I.codec = 'Speex'; I.rate = l32(b, 36); return { hz: I.rate, kom: 0 }; }
    if (s.slice(0, 5) === '\x7fFLAC') { streaminfo(z, b, 17); return { hz: I.rate, flac: 1 }; }
    return null;
  }
  async function ogg(z, r, p, kon) {
    let kto = -1, k = null, pak = [], nr = 0, gotowe = false, ile = 0; const od = p;
    while (p + 27 <= kon && !gotowe && p - od < NAJW) {
      const n = await r.wez(p, 27); if (znaki(n, 0, 4) !== 'OggS') break; const s = l32(n, 14), nowy = n[5] & 2, ls = n[26], seg = (await r.wez(p + 27, ls)).slice(); let d = 0; for (const x of seg) d += x; p += 27 + ls;
      if (kto < 0 && nowy || s === kto) {
        const b = await r.wez(p, d); let q = 0, a = 0;
        for (let i = 0; i < ls && !gotowe; i++) {
          a += seg[i]; if (seg[i] === 255 && i < ls - 1) continue;
          pak.push(b.slice(q, q + a)); ile += a; q += a; a = 0; if (seg[i] === 255) break; if (ile > NAJW) { gotowe = true; break; }
          const c = lacz(pak); pak = []; ile = 0;
          if (kto < 0) { k = poczatek(z, c); if (k) { kto = s; nr = 1; } break; }
          try {
            if (k.flac) { const typ = c[0] & 127; if (c[0] === 255) gotowe = true; else { if (typ === 4) komentarze(z, c, 4); if (typ === 6 && z.opcje.okladka) obrazFlac(z, c.subarray(4)); if (c[0] & 128) gotowe = true; } } else { komentarze(z, c, k.kom); gotowe = true; }
          } catch { gotowe = true; }
          if (++nr > 200) gotowe = true;
        }
      }
      p += d;
    }
    if (!k) return;
    const I = z.info, start = p; // długość z licznika próbek na ostatniej stronie tego strumienia
    if (!I.duration) for (const ileB of [OKNO, 1 << 20]) {
      const q = Math.max(od, kon - ileB), b = await r.wez(q, kon - q); let naj = -1;
      for (let i = b.length - 27; i >= 0 && naj < 0; i--) if (b[i] === 79 && b[i + 1] === 103 && b[i + 2] === 103 && b[i + 3] === 83 && !b[i + 4] && l32(b, i + 14) === kto && !(b32(b, i + 6) === 4294967295 && b32(b, i + 10) === 4294967295)) naj = l64(b, i + 6);
      if (naj >= 0) { I.duration = Math.max(0, naj - (k.pomin || 0)) / k.hz; break; } if (q === od) break;
    }
    if (I.duration && !I.bitrate) I.bitrate = (kon - start) * 8 / I.duration;
  }

  // ---- MP4 ----
  async function* atomy(r, p, kon) {
    for (let i = 0; i < 1e5 && p + 8 <= kon; i++) { const n = await r.wez(p, 16); let d = b32(n, 0), g = 8; const typ = znaki(n, 4, 4); if (d === 1) { d = b64(n, 8); g = 16; } else if (d === 0) d = kon - p; if (d < g) return; yield { typ, od: p + g, kon: Math.min(kon, p + d), p }; p += d; }
  }
  const znajdz = async (r, a, typ) => { for await (const x of atomy(r, a.od, a.kon)) if (x.typ === typ) return x; return null; };
  function esds(b, p, kon) { // opis strumienia: rodzaj dźwięku i średnia przepływność
    const w = { typ: 0, sr: 0 }; let g = 0;
    while (p + 2 < kon && g++ < 4) { const t = b[p++]; let d = 0, x; do { x = b[p++]; d = d << 7 | x & 127; } while (x & 128); if (t === 3) { const f = b[p + 2]; p += 3 + (f & 128 ? 2 : 0) + (f & 64 ? 1 + b[p + 3] : 0) + (f & 32 ? 2 : 0); } else if (t === 4) { w.typ = b[p]; w.sr = b32(b, p + 9); break; } else p += d; }
    return w;
  }
  const KMP4 = { alac: 'ALAC', fLaC: 'FLAC', Opus: 'Opus', 'ac-3': 'AC-3', 'ec-3': 'E-AC-3', '.mp3': 'MP3' };
  async function sciezka(z, r, a) {
    const m = await znajdz(r, a, 'mdia'), h = m && await znajdz(r, m, 'hdlr'); if (!h || znaki(await r.wez(h.od + 8, 4), 0, 4) !== 'soun') return null;
    const md = await znajdz(r, m, 'mdhd'), mi = await znajdz(r, m, 'minf'), st = mi && await znajdz(r, mi, 'stbl'), sd = st && await znajdz(r, st, 'stsd'); if (!md || !sd) return null;
    const c = (await r.wez(md.od, 32)).slice(), skala = c[0] ? b32(c, 20) : b32(c, 12), dl = c[0] ? b64(c, 24) : b32(c, 16), tk = await znajdz(r, a, 'tkhd'), th = tk ? (await r.wez(tk.od, 24)).slice() : null;
    const w = { nr: th ? b32(th, th[0] ? 20 : 12) : 0, skala, duration: skala && dl < 4294967295 ? dl / skala : 0, codec: '', bits: 0, rate: 0, bitrate: 0 };
    const b = (await r.wez(sd.od + 8, Math.min(4096, sd.kon - sd.od - 8))).slice(), f = znaki(b, 4, 4), v = b16(b, 16); w.bits = b16(b, 26); w.rate = b16(b, 32); w.codec = KMP4[f] || (/^(sowt|twos|lpcm|ipcm|fpcm|in24|in32|fl32|raw )$/.test(f) ? 'WAV' : '');
    const kon = Math.min(b.length, b32(b, 0)); let p = 36 + (v === 1 ? 16 : v === 2 ? 36 : 0);
    for (let g = 0; p + 8 <= kon && g < 20; g++) {
      const d = b32(b, p), t = znaki(b, p + 4, 4); if (t === 'wave') { p += 8; continue; } if (d < 8) break;
      if (t === 'esds') { const e = esds(b, p + 12, p + d); w.codec = e.typ === 0x6b || e.typ === 0x69 ? 'MP3' : e.typ === 0x40 || e.typ >= 0x66 && e.typ <= 0x68 ? 'AAC' : e.typ === 0xdd ? 'Ogg Vorbis' : w.codec; w.bitrate = e.sr; }
      if (t === 'alac' && d >= 36) { w.bits = b[p + 17]; w.rate = b32(b, p + 32); w.bitrate = b32(b, p + 28); }
      if (t === 'dfLa') { const s = p + 16; w.rate = b[s + 10] << 12 | b[s + 11] << 4 | b[s + 12] >> 4; w.bits = ((b[s + 12] & 1) << 4 | b[s + 13] >> 4) + 1; }
      p += d;
    }
    if (f === 'mp4a' && !w.codec) w.codec = 'AAC';
    const sz = await znajdz(r, st, 'stsz'); // rozmiary próbek: prawdziwa średnia zamiast deklarowanej
    if (sz && w.duration) { const n = await r.wez(sz.od, 12), stala = b32(n, 4), ile = b32(n, 8); let s = 0; if (stala) s = stala * ile; else if (ile && ile * 4 <= sz.kon - sz.od - 12 && ile < 5e6) { const t = await r.wez(sz.od + 12, ile * 4); for (let i = 0; i < ile; i++) s += b32(t, i * 4); } if (s) w.bitrate = s * 8 / w.duration; }
    return w;
  }
  const NMP4 = { '\xa9nam': 'title', '\xa9ART': 'artist', '\xa9alb': 'album', aART: 'albumArtist', '\xa9day': 'date', '\xa9lyr': 'text' };
  const NKEYS = { title: 'title', artist: 'artist', album: 'album', albumartist: 'albumArtist', year: 'year', creationdate: 'date', date: 'date', track: 'track', tracknumber: 'track' };
  async function ilst(z, r, a, klucze) {
    for await (const x of atomy(r, a.od, a.kon)) {
      if (x.typ === 'covr' && !z.opcje.okladka) continue; let nazwa = '';
      for await (const d of atomy(r, x.od, x.kon)) {
        if (d.typ === 'name') nazwa = utf8((await r.wez(d.od + 4, d.kon - d.od - 4)).slice());
        if (d.typ !== 'data') continue;
        const b = await r.wez(d.od, d.kon - d.od), t = b32(b, 0) & 0xffffff, w = b.subarray(8), nap = () => t === 2 || t === 5 ? tekst(w, 'utf-16be') : utf8(w), k = klucze && klucze[b32Typ(x.typ)];
        if (x.typ === 'covr') z.obraz(ZR.mp4, w.slice(), t === 13 ? 'image/jpeg' : t === 14 ? 'image/png' : '');
        else if (x.typ === 'trkn' || x.typ === 'disk') { if (w.length >= 4) z.daj(ZR.mp4, x.typ === 'trkn' ? 'track' : 'disc', String(b16(w, 2))); }
        else if (x.typ === '----') z.nazwa(ZR.mp4, nazwa, nap());
        else if (NMP4[x.typ]) z.daj(ZR.mp4, NMP4[x.typ], nap());
        else if (k) { const p = NKEYS[k.replace(/^.*\./, '').replace(/[\s_-]/g, '').toLowerCase()]; if (/artwork$/i.test(k)) z.obraz(ZR.mp4, w.slice(), ''); else if (p) z.daj(ZR.mp4, p, nap()); }
      }
    }
  }
  const b32Typ = s => (s.charCodeAt(0) << 24 | s.charCodeAt(1) << 16 | s.charCodeAt(2) << 8 | s.charCodeAt(3)) >>> 0;
  async function meta(z, r, a) {
    const n = await r.wez(a.od, 8); let od = a.od; if (znaki(n, 4, 4) !== 'hdlr') od += 4; // raz jest tu numer wersji, a raz nie
    let klucze = null, lista = null;
    for await (const x of atomy(r, od, a.kon)) {
      if (x.typ === 'keys') { const b = (await r.wez(x.od, x.kon - x.od)).slice(); klucze = {}; for (let p = 8, i = 1; p + 8 <= b.length; i++) { const d = b32(b, p); if (d < 8) break; klucze[i] = utf8(b.subarray(p + 8, p + d)); p += d; } }
      if (x.typ === 'ilst') lista = x;
    }
    if (lista) await ilst(z, r, lista, klucze);
  }
  async function mp4(z, r, p, kon) {
    const sc = [], dom = {}, suma = {}; let film = 0, cale = 0;
    for await (const a of atomy(r, p, kon)) {
      if (a.typ === 'moov') {
        for await (const x of atomy(r, a.od, a.kon)) {
          if (x.typ === 'mvhd') { const b = await r.wez(x.od, 32), s = b[0] ? b32(b, 20) : b32(b, 12), d = b[0] ? b64(b, 24) : b32(b, 16); film = s; cale = s && d < 4294967295 ? d / s : 0; }
          else if (x.typ === 'trak') { let s = null; try { s = await sciezka(z, r, x); } catch { /* zepsuta ścieżka */ } if (s) sc.push(s); }
          else if (x.typ === 'udta') { const m = await znajdz(r, x, 'meta'); if (m) try { await meta(z, r, m); } catch { /* zepsute tagi */ } }
          else if (x.typ === 'meta') try { await meta(z, r, x); } catch { /* zepsute tagi */ }
          else if (x.typ === 'mvex') for await (const y of atomy(r, x.od, x.kon)) { const b = await r.wez(y.od, 24); if (y.typ === 'trex') dom[b32(b, 4)] = [b32(b, 12), b32(b, 16)]; if (y.typ === 'mehd' && film) cale = cale || (b[0] ? b64(b, 4) : b32(b, 4)) / film; }
        }
      } else if (a.typ === 'moof') for await (const t of atomy(r, a.od, a.kon)) { // plik w kawałkach: długość i rozmiar z każdego kawałka
        if (t.typ !== 'traf') continue; let nr = 0, [dd, ds] = [0, 0];
        for await (const x of atomy(r, t.od, t.kon)) {
          const b = await r.wez(x.od, x.kon - x.od), f = b24(b, 1);
          if (x.typ === 'tfhd') { nr = b32(b, 4); [dd, ds] = dom[nr] || [0, 0]; let q = 8 + (f & 1 ? 8 : 0) + (f & 2 ? 4 : 0); if (f & 8) { dd = b32(b, q); q += 4; } if (f & 16) ds = b32(b, q); }
          if (x.typ === 'trun') { const s = suma[nr] || (suma[nr] = [0, 0]), ile = b32(b, 4), kr = ((f >> 8 & 1) + (f >> 9 & 1) + (f >> 10 & 1) + (f >> 11 & 1)) * 4; let q = 8 + (f & 1 ? 4 : 0) + (f & 4 ? 4 : 0); if (!kr) { s[0] += dd * ile; s[1] += ds * ile; } else for (let i = 0; i < ile && q + kr <= b.length; i++, q += kr) { s[0] += f & 256 ? b32(b, q) : dd; s[1] += f & 512 ? b32(b, q + (f & 256 ? 4 : 0)) : ds; } }
        }
      }
    }
    const s = sc[0]; if (!s) return; const k = suma[s.nr];
    if (k && s.skala && k[0]) { s.duration += k[0] / s.skala; s.bitrate = k[1] * 8 * s.skala / k[0]; }
    Object.assign(z.info, { codec: s.codec, bits: s.bits, rate: s.rate, bitrate: s.bitrate, duration: s.duration || cale });
  }

  // ---- WAV ----
  const NRIFF = { INAM: 'title', TITL: 'title', IART: 'artist', IPRD: 'album', ICRD: 'date', YEAR: 'year', ITRK: 'track', IPRT: 'track', TRCK: 'track', PRT1: 'track' };
  async function wav(z, r, p, kon) {
    const I = z.info, info = []; let sek = 0, dane = 0, prawdziwe = 0, kod = 0, blok = 0, probki = 0, pcm = false; p += 12;
    for (let i = 0; i < 1e4 && p + 8 <= kon; i++) {
      const n = await r.wez(p, 8), typ = znaki(n, 0, 4); let d = l32(n, 4); p += 8;
      if (typ === 'ds64') prawdziwe = l64(await r.wez(p, 16), 8);
      else if (typ === 'fmt ') { const b = await r.wez(p, Math.min(d, 40)); let f = l16(b, 0); if (f === 0xfffe && b.length >= 26) f = l16(b, 24); pcm = [1, 3, 6, 7].includes(f); I.codec = [1, 2, 3, 6, 7, 17].includes(f) ? 'WAV' : f === 0x55 ? 'MP3' : f === 0xff || f === 0x1610 ? 'AAC' : f === 0xf1ac ? 'FLAC' : ''; I.rate = l32(b, 4); sek = l32(b, 8); blok = l16(b, 12); I.bits = l16(b, 14); }
      else if (typ === 'data') { if (d === 4294967295 && prawdziwe) d = prawdziwe; if (d === 4294967295 || p + d > kon || !d && p < kon && kon - p > 4096) d = kon - p; dane += d; }
      else if (typ === 'LIST' && d < NAJW) { const b = (await r.wez(p, d)).slice(); if (znaki(b, 0, 4) === 'INFO') for (let q = 4; q + 8 <= b.length;) { const e = l32(b, q + 4); info.push([znaki(b, q, 4), b.subarray(q + 8, q + 8 + e)]); q += 8 + e; while (q < b.length && !b[q]) q++; } }
      else if (typ === 'fact' && d >= 4) probki = l32(await r.wez(p, 4), 0);
      else if (typ === 'CSET') kod = l16(await r.wez(p, 2), 0);
      else if (/^id3 $/i.test(typ)) try { await id3v2(z, r, p); } catch { /* zepsuty tag */ }
      p += d + (d & 1);
    }
    for (const [n, b] of info) if (NRIFF[n]) { const w = b.subarray(0, koniec(b, 0, 0)[0]); let t = ''; try { t = kod && kod !== 65001 ? new TextDecoder(kod === 28591 ? 'iso-8859-1' : 'windows-' + kod).decode(w) : utf8(w); } catch { t = utf8(w); } z.daj(ZR.riff, NRIFF[n], t); }
    if (sek) { I.bitrate = sek * 8; I.duration = Math.max(0, dane - (blok && dane % blok)) / sek; }
    if (!pcm && probki && probki < 4294967295 && I.rate) { I.duration = probki / I.rate; I.bitrate = dane * 8 / I.duration; } // dźwięk spakowany: liczba próbek jest pewniejsza
  }

  async function czytaj(rozmiar, daj, opcje) {
    const z = zbior(opcje || {}), r = zrodlo(rozmiar, daj); let p = 0;
    for (let i = 0; i < 8; i++) { let q = p; try { q = await id3v2(z, r, p); } catch { break; } if (q === p) break; p = q; }
    let b = await r.wez(p, 16), s = znaki(b, 0, 4); const przed = p; // za tagiem bywa wypełnienie zerami
    if (p && b.length && !b[0]) { for (let i = 0; i < 64 && b.length; i++) { b = await r.wez(p, OKNO); const k = b.findIndex(x => x); if (k >= 0) { p += k; break; } p += b.length; } b = await r.wez(p, 16); s = znaki(b, 0, 4); }
    try {
      if (s === 'RIFF' || s === 'RF64' || s === 'BW64') { if (znaki(b, 8, 4) === 'WAVE') await wav(z, r, p, rozmiar); }
      else if (/^(ftyp|moov|mdat|free|skip|wide|pnot|styp|moof)$/.test(znaki(b, 4, 4))) await mp4(z, r, p, rozmiar);
      else {
        const kon = await ogon(z, r, przed);
        if (s === 'fLaC') await flac(z, r, p, kon); else if (s === 'OggS') await ogg(z, r, p, kon); else await mpeg(z, r, p, kon);
      }
    } catch { /* oddajemy to, co już jest */ }
    for (const x of z.sync) { if (x.klatki) for (const y of x.sync) y.t = Math.round(y.t * 1e6 * (z.ramka || 0)) / 1000; delete x.klatki; }
    return z.wynik();
  }
  const zPliku = (f, opcje) => czytaj(f.size, async (od, ile) => new Uint8Array(await f.slice(od, od + ile).arrayBuffer()), opcje);
  return { czytaj, zPliku };
})();
if (typeof module !== 'undefined') module.exports = PakerTagi;
