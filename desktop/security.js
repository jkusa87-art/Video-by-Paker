'use strict';
const BASE = 'https://pakersoft.com/wideo/';
// OAuth client was registered before the domain migration; the old callback
// redirects to the canonical page. Keep exact registered URI; do not broaden trust.
const AUTH_REDIRECT = 'https://jkusa87-art.github.io/wideo/auth.html';
const ORIGIN = new URL(BASE).origin;
const TTL = 10 * 60 * 1000;
const SITE_HOSTS = Object.freeze({ twitch:'twitch.tv', vimeo:'vimeo.com', dailymotion:'dailymotion.com', peertube:'sepiasearch.org', archive:'archive.org', tvp:'tvp.pl', cda:'cda.pl', player:'player.pl', netflix:'netflix.com', hbomax:'hbomax.com', disney:'disneyplus.com', prime:'primevideo.com', youtube:'youtube.com' });
const DRM_SITES = new Set(['netflix', 'hbomax', 'disney', 'prime']);
const needsDrm = id => DRM_SITES.has(id);
function httpsUrl(value) {
  if (typeof value !== 'string' || value.length > 16384 || /[\s\u0000-\u001f\u007f\\]/.test(value)) return null;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.hostname && !u.username && !u.password && !u.port ? u : null;
  } catch { return null; }
}
function mainPage(value) {
  const u = httpsUrl(value);
  return !!u && u.origin === ORIGIN && ['/wideo/', '/wideo/index.html'].includes(u.pathname);
}
function siteAllowed(value, id) {
  const u = httpsUrl(value), host = Object.hasOwn(SITE_HOSTS,id) ? SITE_HOSTS[id] : null;
  return !!u && !!host && (u.hostname === host || u.hostname.endsWith('.' + host));
}
const videoId = id => typeof id === 'string' && /^[\w-]{11}$/.test(id);
function authStart(value, now = Date.now()) {
  const u = httpsUrl(value);
  if (!u || u.origin !== 'https://accounts.google.com' || u.pathname !== '/o/oauth2/v2/auth') return null;
  const p = u.searchParams;
  if (['state','redirect_uri','response_type','scope','client_id'].some(k=>p.getAll(k).length!==1)) return null;
  const state = p.get('state');
  if (!/^desktop\.[0-9a-f]{64}$/.test(state) || p.get('redirect_uri') !== AUTH_REDIRECT || p.get('response_type') !== 'token' || p.get('scope') !== 'https://www.googleapis.com/auth/youtube.readonly' || !p.get('client_id')) return null;
  return {state, at:now};
}
function authCallback(value, attempt, now = Date.now()) {
  if (!attempt || now < attempt.at || now - attempt.at > TTL || typeof value !== 'string' || value.length > 16384) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'paker-video:' || u.hostname !== 'auth' || (u.pathname && u.pathname !== '/') || u.username || u.password || u.port || u.hash) return null;
    const p = u.searchParams;
    if (['state','access_token','expires_in'].some(k=>p.getAll(k).length!==1) || p.has('error') || p.get('state') !== attempt.state) return null;
    const token = p.get('access_token'), secs = p.get('expires_in');
    if (!token || token.length > 8192 || /[\s\u0000-\u001f\u007f]/.test(token) || !/^\d{1,5}$/.test(secs) || +secs < 1 || +secs > 86400) return null;
    return new URLSearchParams({access_token:token,state:attempt.state,expires_in:String(Math.min(+secs,3600))}).toString();
  } catch { return null; }
}
// Uprawnienia strony w głównym oknie: kopiowanie linku i pełny ekran odtwarzacza. Reszta (kamera, mikrofon, położenie…) zostaje zablokowana.
const mainPermission = permission => permission === 'clipboard-sanitized-write' || permission === 'fullscreen';
// Dwa adresy logowania Google, nic więcej.
const googleForm = (url, body) => ['https://oauth2.googleapis.com/device/code', 'https://oauth2.googleapis.com/token'].includes(url) && typeof body === 'string' && body.length < 8192;
module.exports = { videoId, googleForm, mainPermission, needsDrm, BASE, AUTH_REDIRECT, ORIGIN, TTL, SITE_HOSTS, httpsUrl, mainPage, siteAllowed, authStart, authCallback };
