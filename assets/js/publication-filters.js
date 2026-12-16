(() => {
  'use strict';
  const form = document.querySelector('#publication-filters');
  if (!form) return;
  const search = document.querySelector('#publication-search');
  const year = document.querySelector('#publication-year');
  const type = document.querySelector('#publication-type');
  const count = document.querySelector('#publication-count');
  const active = document.querySelector('#active-publication-filters');
  const subject = document.querySelector('#active-subject');
  const clear = document.querySelector('#clear-publication-filters');
  const empty = document.querySelector('#publication-empty');
  const buttons = [...document.querySelectorAll('[data-topic]')];
  const groups = [...document.querySelectorAll('[data-year-group]')];
  const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rows = [...document.querySelectorAll('[data-publication]')].map(element => ({
    element,
    text: normalize(element.textContent),
    year: element.dataset.year,
    type: element.dataset.type,
    topics: element.dataset.topics.split('|')
  }));
  let topic = '';

  function filter() {
    const words = normalize(search.value.trim()).split(/\s+/).filter(Boolean);
    let shown = 0;
    rows.forEach(row => {
      const match = words.every(word => row.text.includes(word)) &&
        (year.value === 'all' || row.year === year.value) &&
        (type.value === 'all' || row.type === type.value) &&
        (!topic || (row.type !== 'Preprint' && row.topics.includes(topic)));
      row.element.hidden = !match;
      if (match) shown++;
    });
    groups.forEach(group => { group.hidden = ![...group.querySelectorAll('[data-publication]')].some(element => !element.hidden); });
    count.textContent = shown === rows.length ? `${shown} paper${shown === 1 ? '' : 's'}` : `${shown} of ${rows.length} papers`;
    empty.hidden = shown !== 0;
    const filtered = Boolean(topic || words.length || year.value !== 'all' || type.value !== 'all');
    active.hidden = !filtered;
    subject.textContent = topic || 'Filtered collection';
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.topic === topic)));
  }

  form.addEventListener('submit', event => { event.preventDefault(); filter(); });
  search.addEventListener('input', filter);
  year.addEventListener('change', filter);
  type.addEventListener('change', filter);
  clear.addEventListener('click', () => { topic = ''; search.value = ''; year.value = 'all'; type.value = 'all'; filter(); });
  buttons.forEach(button => button.addEventListener('click', () => {
    topic = topic === button.dataset.topic ? '' : button.dataset.topic;
    filter();
    document.querySelector('#all-publications').scrollIntoView({behavior: 'auto', block: 'start'});
    document.querySelector('#all-title').focus({preventScroll: true});
  }));
})();
