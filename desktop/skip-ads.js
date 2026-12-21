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
})();
