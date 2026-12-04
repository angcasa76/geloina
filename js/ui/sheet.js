import { $, h, show, tierVar, whenTag } from './dom.js';
import { TIERS } from '../tiers.js';

// Krillion-style answer sheet: every accepted answer grouped by tier.
export function openSheet(prompt, result) {
  $('#sheet-title').replaceChildren(prompt.text, ...(whenTag(prompt) ? [' ', whenTag(prompt)] : []));
  const body = $('#sheet-body');
  body.replaceChildren();
  const mine = result?.accepted ? result.answerName : null;
  for (const t of TIERS) {
    const items = prompt.answers.filter(a => a.tier === t.id)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!items.length) continue;
    body.append(h('section', { class: 'tier-group', style: tierVar(t.id) },
      h('h3', {}, t.label, ' ', h('small', {}, `${t.subtitle ? t.subtitle + ', ' : ''}${t.points} pts`)),
      h('ul', {}, items.map(a => h('li', {
        class: a.name === mine ? 'mine' : null,
        'data-search': [a.name, ...(a.aliases || [])].join(' ').toLowerCase(),
      }, a.name)))));
  }
  const search = $('#sheet-search');
  search.value = '';
  filter('');
  show($('#sheet'));
  setTimeout(() => body.querySelector('.mine')?.scrollIntoView({ block: 'center' }), 50);
}

function filter(q) {
  const term = q.trim().toLowerCase();
  for (const g of document.querySelectorAll('#sheet .tier-group')) {
    let any = false;
    for (const li of g.querySelectorAll('li')) {
      const hit = !term || li.dataset.search.includes(term);
      li.hidden = !hit;
      any = any || hit;
    }
    g.hidden = !any;
  }
}

export function initSheet() {
  $('#sheet-search').addEventListener('input', e => filter(e.target.value));
  $('#sheet-close').addEventListener('click', () => show($('#sheet'), false));
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') show($('#sheet'), false); });
}
