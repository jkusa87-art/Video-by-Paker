/* YouTube Music: gdy reklamy nie uda się zablokować, naciska „Pomiń”, jak tylko serwis na to pozwoli. */
(() => {
  if (location.protocol !== 'https:' || location.hostname !== 'music.youtube.com') return;
  const { ipcRenderer } = require('electron'), SEL = '.html5-video-player.ad-showing :is(button.ytp-skip-ad-button, button.ytp-ad-skip-button, button.ytp-ad-skip-button-modern)';
  const ready = b => b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  let last = null, busy = false;
  async function skip() {
    const b = document.querySelector(SEL); if (!ready(b)) { last = null; return; } if (last === b || busy) return; busy = true;
    try { if (await ipcRenderer.invoke('adblockActive') && document.querySelector(SEL) === b && ready(b)) { last = b; b.click(); } } catch { /* program się zamyka */ } finally { busy = false; }
  }
  addEventListener('DOMContentLoaded', () => { new MutationObserver(skip).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-disabled', 'hidden', 'style'] }); skip(); }, { once: true });
})();
