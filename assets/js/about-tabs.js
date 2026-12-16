(() => {
  'use strict';
  const tablist = document.querySelector('[data-about-tabs]');
  if (!tablist) return;
  const tabs = [...tablist.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  if (!tabs.length || panels.some(panel => !panel)) return;
  const storageKey = 'rami-musharrafieh-about-tab';

  function select(index, focus = false) {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    try { sessionStorage.setItem(storageKey, tabs[index].id); } catch {}
    if (focus) tabs[index].focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      select(next, true);
    });
  });

  let initial = 0;
  try { initial = Math.max(0, tabs.findIndex(tab => tab.id === sessionStorage.getItem(storageKey))); } catch {}
  select(initial);
  tablist.hidden = false;

  document.querySelectorAll('.hobby-card').forEach(card => {
    const button = card.querySelector('.hobby-flip-toggle');
    if (!button) return;
    let mouseInside = false, lastPointer = '';
    const editing = () => document.body.classList.contains('is-editing');
    function flip(value) {
      const shown = Boolean(value && !editing());
      const title = card.querySelector('h3').textContent.trim();
      card.classList.toggle('is-flipped', shown);
      button.setAttribute('aria-pressed', String(shown));
      button.setAttribute('aria-label', `Show ${title} ${shown ? 'text' : 'illustration'}`);
    }
    card.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') { mouseInside = true;flip(true); }
    });
    card.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') {
        mouseInside = false;
        if (!button.matches(':focus-visible')) flip(false);
      }
    });
    button.addEventListener('pointerdown', event => {
      lastPointer = event.pointerType;
      if (event.pointerType === 'mouse') event.preventDefault();
    });
    button.addEventListener('click', event => {
      if (lastPointer === 'mouse' && mouseInside && event.detail > 0) return;
      flip(!card.classList.contains('is-flipped'));
    });
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) flip(true); });
    button.addEventListener('blur', () => { if (!mouseInside) flip(false); });
    button.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault();flip(false); }
    });
    flip(false);button.hidden = false;
  });
})();
