/* YouTube Music bez reklam, ta sama zasada co w przeglądarkach z blokadą reklam:
   1) z odpowiedzi serwisu znika lista reklam, zanim zobaczy ją odtwarzacz,
   2) gdyby reklama mimo to się pojawiła, jest wyciszana i przewijana do końca. */
(() => {
  if (window.__pakerNoAds || !/(^|\.)youtube\.com$/.test(location.hostname)) return;
  Object.defineProperty(window, '__pakerNoAds', { value: true });
  const KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams', 'adParams'];
  const clean = o => {
    if (!o || typeof o !== 'object') return o;
    const list = Array.isArray(o) ? o : [o];
    for (const x of list) for (const y of [x, x && x.playerResponse, x && x.response]) if (y && typeof y === 'object') for (const k of KEYS) if (k in y) { try { delete y[k]; } catch { /* zamrożony obiekt */ } }
    return o;
  };
  const parse = JSON.parse;
  JSON.parse = function (...a) { return clean(parse.apply(this, a)); };
  const json = Response.prototype.json;
  Response.prototype.json = function () { return json.call(this).then(clean); };
  let first; try { Object.defineProperty(window, 'ytInitialPlayerResponse', { configurable: true, get: () => first, set: v => { first = clean(v); } }); } catch { /* już ustawione */ }

  let muted = null;
  const watch = () => {
    const box = document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting'), v = (box || document).querySelector('video');
    if (!box) { if (muted) { muted.muted = false; muted = null; } return; }
    if (!v) return;
    if (!v.muted) { v.muted = true; muted = v; }
    if (isFinite(v.duration) && v.duration > 0 && v.currentTime < v.duration - .15) { try { v.currentTime = v.duration - .1; } catch { /* jeszcze nie wczytany */ } }
    const b = box.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern'); if (b) b.click();
  };
  const begin = () => {
    const css = document.createElement('style');
    css.textContent = 'ytmusic-mealbar-promo-renderer, ytmusic-statement-banner-renderer, ytmusic-companion-ad-renderer, ytd-companion-slot-renderer, .ytp-ad-overlay-container, .ytp-ad-image-overlay, #player-ads, #masthead-ad { display: none !important; }';
    (document.head || document.documentElement).appendChild(css);
    new MutationObserver(watch).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    setInterval(watch, 400);
  };
  if (document.documentElement) begin(); else addEventListener('DOMContentLoaded', begin, { once: true });
})();
