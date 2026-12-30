/* Film ze zwykłej strony YouTube na telewizorze: sam odtwarzacz na całym ekranie, pilot steruje odtwarzaniem.
   Gra tu oficjalny odtwarzacz na stronie YouTube, bez zmian; chowamy tylko resztę strony. */
(function () {
  if (window.pakerFilm || !/youtube\.com$/.test(location.hostname)) return;
  var started = false, shown = 0, bar = null, off = [], old = null;
  function $(s) { return document.querySelector(s); }
  function box() { // właściwy odtwarzacz strony filmu, a nie mały podgląd z listy
    var l = document.querySelectorAll('#movie_player'); for (var i = 0; i < l.length; i++) if (l[i].querySelector('video') && !(l[i].closest && l[i].closest('#inline-preview-player,ytd-miniplayer,ytd-video-preview'))) return l[i]; return null;
  }
  function undo() { off.forEach(function (e) { e.style.removeProperty('display'); }); off = []; if (old) old.removeAttribute('style'); old = null; }
  function set(e, o) { for (var k in o) e.style.setProperty(k, o[k], 'important'); }
  function wide() {
    var p = box(), v = p && p.querySelector('video'); if (!p || !v) return null; if (old && old !== p) undo(); old = p;
    for (var e = p; e && e !== document.body; e = e.parentElement) {
      if (off.indexOf(e) >= 0) { off.splice(off.indexOf(e), 1); e.style.removeProperty('display'); } if (e !== p) set(e, { transform: 'none', filter: 'none', contain: 'none', overflow: 'visible', visibility: 'visible' });
      for (var s = e.parentElement ? e.parentElement.firstElementChild : null; s; s = s.nextElementSibling) if (s !== e && s !== bar && !/^(SCRIPT|STYLE|LINK)$/.test(s.tagName) && !s.contains(p) && !/consent|dialog/i.test(s.tagName) && !s.querySelector('[role=dialog]') && off.indexOf(s) < 0) { off.push(s); set(s, { display: 'none' }); }
    }
    set(p, { position: 'fixed', top: '0', left: '0', width: '100vw', height: '100vh', 'max-width': 'none', 'max-height': 'none', 'z-index': '2147483000', background: '#000' });
    var c = v.parentElement; if (c && c !== p) set(c, { width: '100%', height: '100%', top: '0', left: '0' });
    set(v, { width: '100vw', height: '100vh', top: '0', left: '0', 'object-fit': 'contain' });
    set(document.documentElement, { overflow: 'hidden', background: '#000' }); set(document.body, { overflow: 'hidden', background: '#000' });
    return v;
  }
  function time(t) { t = Math.floor(t || 0); var h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s).slice(-2); }
  function paint(v) {
    if (!bar) {
      bar = document.createElement('div'); set(bar, { position: 'fixed', left: '4vw', right: '4vw', bottom: '4vh', 'z-index': '2147483600', display: 'flex', 'align-items': 'center', gap: '14px', font: '600 16px sans-serif', color: '#fff', padding: '10px 16px', background: 'rgba(0,0,0,.65)', 'border-radius': '14px' });
      ['span', 'i', 'span'].forEach(function (n) { bar.appendChild(document.createElement(n)); }); var i = bar.children[1]; set(i, { flex: '1', height: '5px', background: 'rgba(255,255,255,.3)', 'border-radius': '3px', overflow: 'hidden', display: 'block' }); i.appendChild(document.createElement('u')); set(i.firstChild, { display: 'block', height: '100%', background: '#ff7a1a' });
      document.body.appendChild(bar);
    }
    var on = Date.now() < shown || (v && v.paused && started); set(bar, { display: on ? 'flex' : 'none' }); if (!on || !v) return;
    bar.children[0].textContent = (v.paused ? '\u275A\u275A  ' : '') + time(v.currentTime); bar.children[2].textContent = isFinite(v.duration) ? time(v.duration) : ''; set(bar.children[1].firstChild, { width: (v.duration ? v.currentTime / v.duration * 100 : 0) + '%' });
  }
  function sound(p, v) { // YouTube potrafi zacząć film bez dźwięku, z przyciskiem „Wyłącz wyciszenie”, którego pilotem nie da się nacisnąć
    var b = p.querySelector('.ytp-unmute'), quiet = v.muted || !!(p.isMuted && p.isMuted()), playing = !v.paused;
    if (quiet) {
      try { if (p.unMute) p.unMute(); if (p.getVolume && p.getVolume() === 0) p.setVolume(100); } catch (e) { /* zostaje sam element wideo */ }
      v.muted = false; if (v.volume === 0) v.volume = 1;
      if (playing && v.paused) { var r = v.play(); if (r && r.catch) r.catch(function () {}); }
    }
    if (b && !v.muted) set(b, { display: 'none' });
  }
  var ccFor = '', ccLeft = 0;
  function captions(p) { // napisy wyłączone w programie: YouTube włącza je sam, zwłaszcza gdy film rusza bez dźwięku
    if (window.pakerCc) return;
    if (!document.getElementById('paker-cc')) { var s = document.createElement('style'); s.id = 'paker-cc'; s.textContent = '.ytp-caption-window-container,.caption-window{display:none!important}'; document.head.appendChild(s); }
    if (ccFor !== location.search) { ccFor = location.search; ccLeft = 5; }
    if (ccLeft > 0) { ccLeft--; try { if (p.setOption) p.setOption('captions', 'track', {}); } catch (e) { /* film bez napisów */ } }
  }
  /* Jakość: YouTube na stronie zaczyna ostrożnie. Prosimy o obraz do pełnego HD (albo do jakości z ustawień programu), a gdy film kilka razy stanie, schodzimy niżej. */
  var LEVELS = ['medium', 'large', 'hd720', 'hd1080'], top = Math.max(0, [360, 480, 720, 1080].indexOf(+window.pakerQ || 1080)), qFor = '', lastT = -1, stuck = 0, stops = 0;
  function quality(p, v) {
    if (qFor !== location.search) { qFor = location.search; lastT = -1; stuck = stops = 0; ask(p); }
    if (v.paused || v.seeking || v.ended || !started) { lastT = -1; stuck = 0; return; }
    if (lastT >= 0 && v.currentTime - lastT < 0.2) { if (++stuck === 2 && ++stops === 3 && !+window.pakerQ && top > 0) { top--; stops = 0; ask(p); } } else stuck = 0;
    lastT = v.currentTime;
  }
  function ask(p) { try { if (p.setPlaybackQualityRange) p.setPlaybackQualityRange(LEVELS[Math.max(0, top - 1)], LEVELS[top]); } catch (e) { /* YouTube dobierze jakość sam */ } }
  window.pakerFilm = function (k) {
    if (k === 'leave') { undo(); if (bar) bar.remove(); window.pakerFilm = null; return ''; }
    var v = wide(), p = box(), ad = !!(p && p.classList.contains('ad-showing')); if (!v) return '';
    if (v.readyState > 0) { sound(p, v); captions(p); if (k === 'tick' && !ad) quality(p, v); }
    if (k !== 'tick') shown = Date.now() + 4000;
    if (k === 'ok') { var skip = ad && $('.ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern'); if (skip && skip.offsetWidth) skip.click(); else if (v.paused) v.play(); else v.pause(); }
    if (!ad && (k === 'left' || k === 'right') && isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration - 1, v.currentTime + (k === 'left' ? -10 : 10)));
    if (k === 'tick' && !started) { if (v.currentTime > 0.5 && !v.paused) started = true; else if (v.paused && v.readyState > 1) { var r = v.play(); if (r && r.catch) r.catch(function () {}); } }
    paint(v); if (k === 'tick' && !started) console.log('PAKER film', v.readyState, v.paused, v.offsetWidth, p.offsetWidth, location.pathname);
    return started && !ad && v.ended ? 'ended' : started || ad ? 'on' : '';
  };
  window.pakerFilm('show');
})();
