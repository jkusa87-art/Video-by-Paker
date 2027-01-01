/* Jeden program z filmami: język i wygląd wybrane przy filmach obowiązują też tutaj. Późniejszy wybór w muzyce zostaje. */
(function () {
  'use strict';
  var N = window.PakerNative; if (!N || !N.shared) return;
  try {
    var s = N.shared(), o = JSON.parse(s); if (localStorage.getItem('paker-razem') === s) return;
    if (o.lang) { localStorage.setItem('paker-lang', o.lang); localStorage.setItem('lang', o.lang); }
    if (o.theme) localStorage.setItem('paker-theme', o.theme);
    localStorage.setItem('paker-razem', s);
  } catch (e) { /* bez pamięci zostaje język systemu */ }
})();
