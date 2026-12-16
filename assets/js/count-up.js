(() => {
  'use strict';
  const numbers = document.querySelectorAll('.publication-stats dd');
  if (!numbers.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const DURATION = 2000;
  const ease = t => 1 - Math.pow(1 - t, 4);
  const counters = [];

  numbers.forEach(dd => {
    const text = dd.textContent.trim();
    if (!/^\d[\d,]*$/.test(text)) return;
    const target = Number(text.replace(/,/g, '')), grouped = text.includes(',');
    const format = n => grouped ? n.toLocaleString('en-US') : String(n);
    const final = document.createElement('span');
    final.className = 'count-up-final';final.textContent = text;
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');shown.textContent = '0';
    shown.className = 'count-up-shown';shown.style.minWidth = `${text.length}ch`;
    dd.replaceChildren(final, shown);
    counters.push({dd, shown, target, format});
  });
  if (!counters.length) return;

  function run(counter) {
    const start = performance.now();
    const step = now => {
      const t = Math.min(1, (now - start) / DURATION);
      counter.shown.textContent = counter.format(Math.round(ease(t) * counter.target));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  const row = counters[0].dd.closest('.publication-stats');
  if (!('IntersectionObserver' in window)) { counters.forEach(run);return; }
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    observer.disconnect();counters.forEach(run);
  }, {threshold: .35});
  observer.observe(row);
})();
