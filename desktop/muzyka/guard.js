'use strict';
/* Pilnuje, dokąd może przejść okno serwisu i jakie okienka (logowanie) może otworzyć. */
const S = require('./security');
const POPUP = { width: 560, height: 720, autoHideMenuBar: true, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } };
function guard(wc, id, openExternal) {
  // Serwisy w czasie grania pytają „czy opuścić stronę?”. Electron nie pokazuje tego pytania, tylko nie zamyka okna, więc X nie działał.
  wc.on('will-prevent-unload', e => e.preventDefault());
  wc.setWindowOpenHandler(({ url, disposition }) => {
    // Okienka logowania muszą zostać osobnym oknem, bo po zalogowaniu oddają wynik stronie, która je otworzyła.
    // Część serwisów otwiera najpierw puste okienko i dopiero potem ustawia mu adres (pilnuje go guard poniżej).
    const popup = disposition === 'new-window' && (url === '' || url === 'about:blank' || S.siteAllowed(url, id));
    if (popup || S.isLogin(url)) return { action: 'allow', overrideBrowserWindowOptions: POPUP };
    if (S.siteAllowed(url, id)) wc.loadURL(url).catch(() => {});
    else if (S.httpsUrl(url)) openExternal(url);
    return { action: 'deny' };
  });
  const block = (e, u) => { if (!S.siteAllowed(u, id)) e.preventDefault(); };
  wc.on('will-navigate', block);
  wc.on('will-redirect', (e, u, _p, main) => { if (main) block(e, u); });
  wc.on('did-create-window', w => guard(w.webContents, id, openExternal));
}
module.exports = { guard };
