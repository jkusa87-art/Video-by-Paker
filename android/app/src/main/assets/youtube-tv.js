/* Film ze zwykłej strony YouTube na telewizorze: sam odtwarzacz na całym ekranie, pilot steruje odtwarzaniem.
   Gra tu oficjalny odtwarzacz na stronie YouTube, bez zmian; chowamy tylko resztę strony. */
(function () {
  if (window.pakerFilm || !/youtube\.com$/.test(location.hostname)) return;
  var started = false, shown = 0, bar = null;
  function $(s) { return document.querySelector(s); }
  function box() { return $('#movie_player') || $('.html5-video-player') || $('#player-container-id'); }
  function set(e, o) { for (var k in o) e.style.setProperty(k, o[k], 'important'); }
  function wide() {
    var p = box(), v = p && p.querySelector('video'); if (!p || !v) return null;
    for (var e = p; e && e !== document.body; e = e.parentElement) {
      if (e !== p) set(e, { transform: 'none', filter: 'none', contain: 'none', overflow: 'visible', visibility: 'visible' });
      for (var s = e.parentElement ? e.parentElement.firstElementChild : null; s; s = s.nextElementSibling) if (s !== e && s !== bar && !/^(SCRIPT|STYLE|LINK)$/.test(s.tagName) && !s.contains(p) && !/consent|dialog/i.test(s.tagName) && !s.querySelector('[role=dialog]')) set(s, { display: 'none' });
    }
    set(p, { position: 'fixed', top: '0', left: '0', width: '100vw', height: '100vh', 'max-width': 'none', 'max-height': 'none', 'z-index': '2147483000', background: '#000' });
    var c = v.parentElement; if (c && c !== p) set(c, { width: '100%', height: '100%', top: '0', left: '0' });
    set(v, { width: '100vw', height: '100vh', top: '0', left: '0', 'object-fit': 'contain' });
    set(document.documentElement, { overflow: 'hidden' }); set(document.body, { overflow: 'hidden', background: '#000' });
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
  window.pakerFilm = function (k) {
    var v = wide(), p = box(), ad = !!(p && p.classList.contains('ad-showing')); if (!v) return '';
    if (k !== 'tick') shown = Date.now() + 4000;
    if (k === 'ok') { var skip = ad && $('.ytp-skip-ad-button,.ytp-ad-skip-button,.ytp-ad-skip-button-modern'); if (skip && skip.offsetWidth) skip.click(); else if (v.paused) v.play(); else v.pause(); }
    if (!ad && (k === 'left' || k === 'right') && isFinite(v.duration)) v.currentTime = Math.max(0, Math.min(v.duration - 1, v.currentTime + (k === 'left' ? -10 : 10)));
    if (k === 'tick' && !started) { if (v.currentTime > 0.5 && !v.paused) started = true; else if (v.paused && v.readyState > 1) { var r = v.play(); if (r && r.catch) r.catch(function () {}); } }
    paint(v); return k === 'tick' && started && !ad && v.ended ? 'ended' : '';
  };
  window.pakerFilm('show');
})();
