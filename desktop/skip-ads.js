(() => {
  if (location.protocol !== 'https:' ||
      !/^(www\.)?youtube(-nocookie)?\.com$/.test(location.hostname) ||
      !location.pathname.startsWith('/embed/')) return;
  const { ipcRenderer } = require('electron');
  let last, pending = false;
  async function skip() {
    const button = document.querySelector(
      '.html5-video-player.ad-showing :is(button.ytp-skip-ad-button, button.ytp-ad-skip-button, button.ytp-ad-skip-button-modern)'
    );
    if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true' ||
        !button.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
      last = null; return;
    }
    if (last === button || pending) return;
    pending = true;
    try {
      if (await ipcRenderer.invoke('adblock-active') &&
          document.querySelector('.html5-video-player.ad-showing :is(button.ytp-skip-ad-button, button.ytp-ad-skip-button, button.ytp-ad-skip-button-modern)') === button &&
          !button.disabled && button.getAttribute('aria-disabled') !== 'true' && button.checkVisibility({opacityProperty:true,visibilityProperty:true})) {
        last=button; button.click();
      }
    } catch { /* no permission */ } finally { pending=false; }
  }
  window.addEventListener('DOMContentLoaded', () => {
    const observer = new MutationObserver(skip);
    observer.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['class', 'disabled', 'aria-disabled', 'hidden', 'style']
    });
    skip();
  }, { once: true });

  // Kliknięcie obok filmu (strona programu daje znać): pasek postępu znika od razu, a wraca przy ruchu myszy nad filmem.
  const HOSTS = ['https://pakersoft.com', 'https://jkusa87-art.github.io'];
  let hidden = null;
  const back = () => { if (hidden) { hidden.style.removeProperty('opacity'); hidden = null; } };
  window.addEventListener('message', (e) => {
    if (!e || e.data !== 'paker:schowaj-pasek' || !HOSTS.includes(e.origin) || hidden || !document.querySelector('.html5-video-player.playing-mode')) return;
    const bar = document.querySelector('.ytPlayerProgressBarHost, .ytp-progress-bar-container'); if (!bar) return;
    // wspólny element całej nakładki: najniższy przodek paska, który ma też przycisk pełnego ekranu, napisów albo ustawień
    let box = bar; while (box && !(box !== bar && box.querySelector('[class*=ClosedCaptioning], [class*=ullscreenButton], .ytp-fullscreen-button'))) box = box.parentElement;
    if (!box || box === document.body || box === document.documentElement || box.querySelector('video')) box = bar;
    hidden = box; box.style.setProperty('opacity', '0', 'important');
    for (const n of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(n, back, { once: true, capture: true });
  });
})();
