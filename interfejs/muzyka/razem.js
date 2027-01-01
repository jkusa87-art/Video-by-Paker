/* Jeden program z filmami: język i wygląd wybrane przy filmach obowiązują też tutaj (późniejszy wybór w muzyce zostaje),
   a listy, ulubione i ustawienia z osobnego programu Cała Twoja Muzyka przechodzą tu raz, przy pierwszym uruchomieniu. */
(function () {
  'use strict';
  var N = window.PakerNative || window.pakerRazem; if (!N || !N.shared) return;
  var get = function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, arr = function (v) { return Array.isArray(v) ? v : []; };
  try {
    var s = N.shared(), o = JSON.parse(s);
    if (localStorage.getItem('paker-razem') !== s) {
      if (o.lang) { localStorage.setItem('paker-lang', o.lang); localStorage.setItem('lang', o.lang); }
      if (o.theme) localStorage.setItem('paker-theme', o.theme);
      localStorage.setItem('paker-razem', s);
    }
  } catch (e) { /* bez pamięci zostaje język systemu */ }
  try {
    if (!N.moved || localStorage.getItem('paker-przeniesione')) return;
    var raw = N.moved(); if (!raw) return; // stary program nie jest zainstalowany albo jeszcze nie zapisał danych: sprawdzimy następnym razem
    var old = JSON.parse(raw), n = 0;
    Object.keys(old).forEach(function (k) {
      if (!/^mu-[a-z]{1,20}$/.test(k) || typeof old[k] !== 'string') return;
      var v; try { v = JSON.parse(old[k]); } catch (e) { return; }
      if (k === 'mu-lists' || k === 'mu-net') { var a = arr(get(k)), has = {}; a.forEach(function (x) { has[x.id] = 1; }); v = a.concat(arr(v).filter(function (x) { return x && x.id && !has[x.id]; })); if (k === 'mu-lists') n += v.length; }
      else if (k === 'mu-fav') { v = arr(get(k)).concat(arr(v)).filter(function (x, i, l) { return typeof x === 'string' && l.indexOf(x) === i; }); n += v.length; }
      else if (localStorage.getItem(k) !== null) return;
      localStorage.setItem(k, JSON.stringify(v));
    });
    localStorage.setItem('paker-przeniesione', '1'); window.pakerMoved = n;
  } catch (e) { /* spróbujemy następnym razem */ }
})();
