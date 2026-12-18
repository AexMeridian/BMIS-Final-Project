/* Order page: kit selection rules + live packing slip. Display only; the server re-checks everything. */
document.addEventListener('DOMContentLoaded', function () {
  var form = document.getElementById('order-form');
  if (!form) return;
  var boxes = Array.prototype.slice.call(form.querySelectorAll('input[name="kits"]'));
  var bundle = boxes.filter(function (b) { return b.value === 'bundle'; })[0];
  var singles = boxes.filter(function (b) { return b.value !== 'bundle'; });
  var $ = function (id) { return document.getElementById(id); };

  // Carry over kits chosen on other pages when this page was opened without ?kits=
  if (!boxes.some(function (b) { return b.checked; }) && !form.querySelector('.err')) {
    var fromQuery = new URLSearchParams(location.search).get('kits');
    var ids = fromQuery ? fromQuery.split(',') : BB.getKits();
    if (ids.indexOf('bundle') > -1) ids = ['bundle'];
    boxes.forEach(function (b) { b.checked = ids.indexOf(b.value) > -1; });
  }

  function normalise(changed) {
    if (changed === bundle && bundle.checked) singles.forEach(function (s) { s.checked = false; });
    else if (changed !== bundle && changed && changed.checked) bundle.checked = false;
    if (singles.every(function (s) { return s.checked; })) { singles.forEach(function (s) { s.checked = false; }); bundle.checked = true; }
  }
  function money(n) { return '$' + n; }
  function esc(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML; }

  function render() {
    var chosen = boxes.filter(function (b) { return b.checked; });
    var total = 0, sep = 0, html = '';
    chosen.forEach(function (b) {
      total += +b.dataset.price; sep += +b.dataset.separate;
      html += '<li class="kit"><div class="top"><span>☑ ' + esc(b.dataset.name) + '</span><span>' + money(b.dataset.price) + '</span></div>' +
        '<div class="its">' + esc(b.dataset.items.split('|').join(' · ')) + '</div></li>';
    });
    $('s-items').innerHTML = html || '<li class="empty">No kits yet. Choose one on the left.</li>';
    $('s-total').textContent = money(total); $('s-sep').textContent = money(sep); $('s-save').textContent = money(sep - total);
    function put(id, v, ph) { var el = $(id); if (v) el.textContent = v; else el.innerHTML = '<span class="empty">' + ph + '</span>'; }
    put('s-name', form.name.value.trim(), 'your name');
    put('s-hall', form.hall.value.trim(), 'college and hall');
    put('s-room', form.room.value.trim(), 'room #');
    var d = form.move_in.value, txt = '';
    if (d) { var p = d.split('-'); txt = new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); }
    put('s-date', txt, 'pick a date');
    BB.setKits(chosen.length && bundle.checked ? ['sleep','bath','study','kitchen','laundry','clean'] : chosen.map(function (b) { return b.value; }));
  }

  boxes.forEach(function (b) { b.addEventListener('change', function () { normalise(b); render(); $('kits-err').textContent = ''; }); });
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  normalise(null); render();

  form.addEventListener('submit', function (e) {
    if (!boxes.some(function (b) { return b.checked; })) {
      e.preventDefault(); $('kits-err').textContent = 'Pick at least one kit (or the Whole Room Bundle).';
      $('kit-fs').scrollIntoView({ behavior: BB.reduced ? 'auto' : 'smooth', block: 'center' });
      return;
    }
    if (!form.checkValidity()) { e.preventDefault(); form.reportValidity(); }
  });
  var err = $('err-summary'); if (err) err.focus();
});
