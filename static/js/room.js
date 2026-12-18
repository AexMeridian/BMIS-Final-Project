/* "Build your room": adds/removes kit items in the SVG, keeps the running total and savings.
   Display only: prices come from the server-rendered page, and the server re-prices every order. */
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    var root = document.getElementById('builder');
    if (!root) return;
    var svg = document.getElementById('room');
    var reduced = BB.reduced;
    var ORDER = ['sleep', 'study', 'kitchen', 'laundry', 'bath', 'clean']; // order the bundle fills the room
    var BUNDLE = { price: +root.dataset.bundlePrice, separate: +root.dataset.bundleSeparate };
    var kits = {};
    root.querySelectorAll('.kit-btn').forEach(function (b) {
      kits[b.dataset.kit] = { btn: b, name: b.dataset.name, price: +b.dataset.price, separate: +b.dataset.separate,
        items: svg.querySelectorAll('.item[data-kit="' + b.dataset.kit + '"]') };
    });
    var $ = function (id) { return document.getElementById(id); };
    var totalEl = $('total'), savedEl = $('saved'), sepVal = $('sep-val'), nudge = $('nudge'), live = $('live');
    var orderBtn = $('order-btn'), fillBtn = $('fill-btn'), switchBtn = $('daynight');
    var selected = [];       // kit ids currently in the room
    var shown = { total: 0, saved: 0 };
    var litTimer = null;

    function calc() {
      var sum = 0, sep = 0;
      selected.forEach(function (id) { sum += kits[id].price; sep += kits[id].separate; });
      if (selected.length === 6) { sum = BUNDLE.price; sep = BUNDLE.separate; }
      return { total: sum, sep: sep, saved: sep - sum, sumKits: selected.reduce(function (a, id) { return a + kits[id].price; }, 0) };
    }

    function tween(el, key, to) {
      var from = shown[key]; shown[key] = to;
      if (reduced || from === to) { el.textContent = '$' + to; return; }
      var t0 = performance.now(), dur = 550;
      (function step(now) {
        var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = '$' + Math.round(from + (to - from) * e);
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    }

    function setItems(id, on, baseDelay, instant) {
      kits[id].items.forEach(function (it, i) {
        it.classList.toggle('instant', !!instant);
        it.style.setProperty('--d', (on && !reduced && !instant ? baseDelay + i * 110 : 0) + 'ms');
        it.classList.toggle('on', on);
      });
      kits[id].btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (instant) requestAnimationFrame(function () { kits[id].items.forEach(function (it) { it.classList.remove('instant'); }); });
    }

    function render(message, litDelay) {
      var c = calc();
      tween(totalEl, 'total', c.total); tween(savedEl, 'saved', c.saved); sepVal.textContent = '$' + c.sep;
      root.classList.toggle('is-empty', selected.length === 0);
      svg.classList.toggle('has-study', selected.indexOf('study') > -1);
      clearTimeout(litTimer);
      var full = selected.length === 6;
      if (full) { litTimer = setTimeout(function () { svg.classList.add('lit'); root.classList.add('is-lit'); }, reduced ? 0 : litDelay || 0); }
      else { svg.classList.remove('lit'); root.classList.remove('is-lit'); }

      if (!selected.length) nudge.innerHTML = 'Pick a kit above and your total starts counting.';
      else if (full) nudge.innerHTML = '<b>Whole room!</b> The bundle price applies: ' + '$' + BUNDLE.price + ' instead of $' + c.sumKits + ' for the six kits.';
      else if (c.sumKits >= BUNDLE.price) nudge.innerHTML = 'Heads up: the bundle is <b>cheaper</b>. $' + BUNDLE.price + ' gets you all six kits.';
      else nudge.innerHTML = 'Add ' + (6 - selected.length) + ' more kit' + (6 - selected.length > 1 ? 's' : '') + ' for the full room at $' + BUNDLE.price + '.';
      if (svg.classList.contains('night') && selected.indexOf('study') < 0 && selected.length) nudge.innerHTML += ' Add the Study Kit to switch on the lamp.';

      fillBtn.textContent = full ? 'Empty the room' : 'Fill the whole room · $' + BUNDLE.price;
      var has = selected.length > 0;
      orderBtn.setAttribute('aria-disabled', has ? 'false' : 'true');
      orderBtn.tabIndex = has ? 0 : -1;
      orderBtn.textContent = has ? 'Order this room · $' + c.total : 'Order this room';
      var q = full ? 'bundle' : selected.join(',');
      orderBtn.setAttribute('href', has ? root.dataset.orderUrl + '?kits=' + q : '#');
      BB.setKits(selected);
      if (message) live.textContent = message + ' Total $' + c.total + ', you save $' + c.saved + '.';
    }

    function toggle(id) {
      var idx = selected.indexOf(id);
      if (idx > -1) { selected.splice(idx, 1); setItems(id, false, 0); render(kits[id].name + ' removed.'); }
      else { selected.push(id); setItems(id, true, 0); render(kits[id].name + ' added.', 900); }
    }

    function fillAll() {
      var seq = 0;
      ORDER.forEach(function (id) {
        if (selected.indexOf(id) < 0) { selected.push(id); setItems(id, true, reduced ? 0 : seq * 420); seq++; }
      });
      render('Whole room added.', seq * 420 + 900);
    }
    function clearAll(instantly) {
      selected.slice().forEach(function (id) { setItems(id, false, 0, instantly); });
      selected = [];
      render(instantly ? '' : 'Room emptied.');
    }

    Object.keys(kits).forEach(function (id) { kits[id].btn.addEventListener('click', function () { toggle(id); }); });
    fillBtn.addEventListener('click', function () { if (selected.length === 6) clearAll(); else fillAll(); });
    $('reset-btn').addEventListener('click', function () { clearAll(); });
    orderBtn.addEventListener('click', function (e) { if (orderBtn.getAttribute('aria-disabled') === 'true') { e.preventDefault(); nudge.textContent = 'Add at least one kit first.'; } });

    function setNight(on, silent) {
      svg.classList.toggle('night', on);
      switchBtn.setAttribute('aria-checked', on ? 'true' : 'false');
      try { sessionStorage.setItem('bb_night', on ? '1' : '0'); } catch (e) {}
      if (!silent) render(on ? 'Night mode.' : 'Day mode.');
    }
    switchBtn.addEventListener('click', function () { setNight(!svg.classList.contains('night')); });

    // restore previous choices instantly, then handle ?add=kit from the Kits page
    var saved = BB.getKits().filter(function (id) { return kits[id]; });
    saved.forEach(function (id) { selected.push(id); setItems(id, true, 0, true); });
    var night = false; try { night = sessionStorage.getItem('bb_night') === '1'; } catch (e) {}
    setNight(night, true);
    render('');
    if (selected.length === 6) { svg.classList.add('lit'); root.classList.add('is-lit'); }
    var add = new URLSearchParams(location.search).get('add');
    if (add) {
      var ids = add === 'bundle' ? ORDER : [add];
      setTimeout(function () {
        if (add === 'bundle') { clearAll(true); fillAll(); }
        else if (kits[add] && selected.indexOf(add) < 0) toggle(add);
        var h = document.getElementById('builder-section'); if (h && h.scrollIntoView) h.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      }, 350);
    }
  });
})();
