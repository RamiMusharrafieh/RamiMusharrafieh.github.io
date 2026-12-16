(() => {
  'use strict';
  const numbers = document.querySelectorAll('.publication-stats dd');
  if (!numbers.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const DURATION = 2000, FONT_WAIT = 800;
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

  const row = counters[0].dd.closest('.publication-stats');
  let frame = 0, observer = null, counting = false;
  const show = share => counters.forEach(c => { c.shown.textContent = c.format(Math.round(share * c.target)); });

  function play() {
    cancelAnimationFrame(frame);
    counting = true;
    show(0);
    if (document.hidden) return;
    let start = null;
    const step = now => {
      if (start === null) start = now;
      const t = Math.min(1, Math.max(0, (now - start) / DURATION));
      show(ease(t));
      if (t < 1) frame = requestAnimationFrame(step);
      else counting = false;
    };
    frame = requestAnimationFrame(step);
  }

  function playOnceSettled() {
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([fonts, new Promise(resolve => setTimeout(resolve, FONT_WAIT))]).then(play);
  }

  function playWhenSeen() {
    cancelAnimationFrame(frame);
    counting = false;
    if (observer) observer.disconnect();
    show(0);
    if (!('IntersectionObserver' in window)) { playOnceSettled();return; }
    observer = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      observer.disconnect();playOnceSettled();
    }, {threshold: .35});
    observer.observe(row);
  }

  playWhenSeen();
  window.addEventListener('pageshow', event => { if (event.persisted) playWhenSeen(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && counting) play(); });
})();
