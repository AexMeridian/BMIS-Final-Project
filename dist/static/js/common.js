/* Shared client-side helpers: mobile nav, scroll reveals, and carrying chosen kits between pages. */
(function () {
  document.documentElement.classList.remove('no-js');
  var KEY = 'bb_kits';
  window.BB = {
    getKits: function () {
      try { return (sessionStorage.getItem(KEY) || '').split(',').filter(Boolean); } catch (e) { return []; }
    },
    setKits: function (arr) {
      try { sessionStorage.setItem(KEY, arr.join(',')); } catch (e) {}
      BB.syncLinks();
    },
    syncLinks: function () {
      var kits = BB.getKits();
      var q = kits.length === 6 ? 'bundle' : kits.join(',');
      document.querySelectorAll('[data-order-link]').forEach(function (a) {
        var base = a.getAttribute('data-base') || a.getAttribute('href').split('?')[0];
        a.setAttribute('data-base', base);
        a.setAttribute('href', q ? base + '?kits=' + q : base);
      });
    },
    reduced: window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  };

  document.addEventListener('DOMContentLoaded', function () {
    BB.syncLinks();

    var btn = document.querySelector('.nav-toggle'), list = document.getElementById('nav-links');
    if (btn && list) {
      btn.addEventListener('click', function () {
        var open = list.classList.toggle('open');
        btn.setAttribute('aria-expanded', open);
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && list.classList.contains('open')) { list.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
      });
    }

    var els = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in-view'); io.unobserve(en.target); } });
      }, { threshold: 0.15 });
      els.forEach(function (el) { io.observe(el); });
    } else { els.forEach(function (el) { el.classList.add('in-view'); }); }
  });
})();

/* Header shadow on scroll and number count-up (display only). */
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    var header = document.querySelector('.site-header');
    if (header) {
      var onScroll = function () { header.classList.toggle('scrolled', window.scrollY > 8); };
      onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    }
    var counters = document.querySelectorAll('[data-count]');
    if (!counters.length) return;
    function run(el) {
      var to = +el.dataset.count, pre = el.dataset.prefix || '';
      if (window.BB.reduced) { el.textContent = pre + to; return; }
      var t0 = performance.now(), dur = 1400;
      el.textContent = pre + '0';
      (function step(now) {
        var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
        el.textContent = pre + Math.round(to * e);
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { run(en.target); io.unobserve(en.target); } });
      }, { threshold: 0.4 });
      counters.forEach(function (el) { io.observe(el); });
    }
  });
})();
