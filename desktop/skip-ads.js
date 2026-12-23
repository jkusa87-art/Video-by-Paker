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

  // Menu ustawień odtwarzacza (jakość, prędkość, napisy): małe okienko przy kole zębatym z X zamiast dużej płachty na środku.
  const sheet = () => [...document.querySelectorAll('.ytSpecBottomSheetLayoutHost')].find((x) => x.getBoundingClientRect().height > 0 && x.checkVisibility({ visibilityProperty: true }));
  const closeMenu = () => { const m = sheet(), box = m && m.closest('bottom-sheet-container'), bg = box && box.querySelector('ytw-scrim, .ytWebScrimHost'); if (bg) bg.click(); return !!bg; };
  window.addEventListener('DOMContentLoaded', () => {
    if (!document.head || !document.body || !document.createElement) return;
    const css = document.createElement('style');
    css.textContent = `
      .ytSpecBottomSheetLayoutHost { position: fixed !important; inset: 44px 10px auto auto !important; transform: none !important; margin: 0 !important; width: min(270px, calc(100vw - 20px)) !important; min-width: 0 !important; max-width: none !important;
        height: auto !important; max-height: calc(100vh - 54px) !important; padding: 30px 0 6px !important; box-sizing: border-box !important; border-radius: 12px !important; background: rgba(28,28,28,.96) !important; box-shadow: 0 6px 24px rgba(0,0,0,.5) !important; }
      .ytSpecBottomSheetLayoutHost > :not(.ytSpecBottomSheetLayoutContentWrapper) { display: none !important; }
      .ytSpecBottomSheetLayoutContentWrapper { height: auto !important; max-height: calc(100vh - 92px) !important; overflow-y: auto !important; scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.35) transparent; }
      .ytSpecBottomSheetLayoutHost .ytListItemViewModelLayoutWrapper { min-height: 34px !important; height: auto !important; padding: 0 12px !important; }
      .ytSpecBottomSheetLayoutHost .ytListItemViewModelMainContainer { min-height: 34px !important; height: 34px !important; align-items: center !important; }
      .ytSpecBottomSheetLayoutHost .ytListItemViewModelTextWrapper, .ytSpecBottomSheetLayoutHost .ytListItemViewModelLeading { min-height: 0 !important; height: 34px !important; }
      .ytSpecBottomSheetLayoutHost .ytListItemViewModelTitle { font-size: 13px !important; line-height: 18px !important; }
      .ytSpecBottomSheetLayoutHost .ytListItemViewModelSelectionText { font-size: 12px !important; }
      .ytWebScrimHostBottomSheet { background: transparent !important; }
      #paker-x { position: fixed; top: 47px; right: 14px; z-index: 2147483647; width: 26px; height: 26px; border: 0; border-radius: 50%; padding: 0; background: none; color: #fff; font: 14px/26px sans-serif; text-align: center; cursor: pointer; }
      #paker-x:hover { background: rgba(255,255,255,.16); } #paker-x[hidden] { display: none; }`;
    document.head.appendChild(css);
    const x = document.createElement('button'); x.id = 'paker-x'; x.type = 'button'; x.textContent = '✕'; x.hidden = true; x.setAttribute('aria-label', 'X');
    x.addEventListener('click', (e) => { e.stopPropagation(); closeMenu(); });
    document.body.appendChild(x);
    let wait = 0; const look = () => { wait = 0; const off = !sheet(); if (x.hidden !== off) x.hidden = off; };
    new MutationObserver(() => { if (!wait) wait = setTimeout(look, 80); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && closeMenu()) { e.stopPropagation(); e.preventDefault(); } }, true);
  }, { once: true });

  // Kliknięcie obok filmu (strona programu daje znać): pasek postępu znika od razu, a wraca przy ruchu myszy nad filmem.
  const HOSTS = ['https://pakersoft.com', 'https://jkusa87-art.github.io'];
  let hidden = null;
  const back = () => { if (hidden) { hidden.style.removeProperty('opacity'); hidden = null; } };
  window.addEventListener('message', (e) => {
    if (!e || e.data !== 'paker:schowaj-pasek' || !HOSTS.includes(e.origin)) return;
    closeMenu();
    if (hidden || !document.querySelector('.html5-video-player.playing-mode')) return;
    const bar = document.querySelector('.ytPlayerProgressBarHost, .ytp-progress-bar-container'); if (!bar) return;
    // wspólny element całej nakładki: najniższy przodek paska, który ma też przycisk pełnego ekranu, napisów albo ustawień
    let box = bar; while (box && !(box !== bar && box.querySelector('[class*=ClosedCaptioning], [class*=ullscreenButton], .ytp-fullscreen-button'))) box = box.parentElement;
    if (!box || box === document.body || box === document.documentElement || box.querySelector('video')) box = bar;
    hidden = box; box.style.setProperty('opacity', '0', 'important');
    for (const n of ['pointermove', 'pointerdown', 'keydown']) window.addEventListener(n, back, { once: true, capture: true });
  });
})();
