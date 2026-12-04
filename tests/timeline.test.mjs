import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whenLabel, isValidWhen } from '../js/timeline.js';
import { validateBank, variantOf, loadBank } from '../js/bank.js';

test('timeline labels read clearly', () => {
  assert.equal(whenLabel('all-time'), 'All-time');
  assert.equal(whenLabel('current'), 'Current');
  assert.equal(whenLabel('since 2000'), 'Since 2000');
  assert.equal(whenLabel('2010-2019'), '2010 to 2019');
  assert.equal(whenLabel('1994 or 2026'), '1994 or 2026');
  assert.equal(whenLabel('before 2000'), 'Before 2000');
  assert.equal(whenLabel('timeless'), '');
  assert.equal(whenLabel(undefined), '');
});

test('only known timeline forms are valid', () => {
  for (const w of ['all-time', 'current', 'timeless', 'since 1980', '2010-2019', '1994 or 2026', 'before 2000']) assert.ok(isValidWhen(w), w);
  for (const w of [undefined, '', 'recent', 'since 80', '2019-2010', 'All-time']) assert.ok(!isValidWhen(w), String(w));
});

const answers = Array.from({ length: 25 }, (_, i) => ({ name: `Bob ${String.fromCharCode(97 + i)}x`, tier: ['alex', 'meelad', 'niall', 'ryan', 'gelo'][i % 5] }));

test('every prompt must say its timeline', () => {
  const errs = validateBank([{ id: 'x', text: 'Name a player', answers }]);
  assert.ok(errs.some(e => /timeline/.test(e)), errs.join('\n'));
  assert.deepEqual(validateBank([{ id: 'x', text: 'Name a player', when: 'all-time', answers }]), []);
  assert.ok(validateBank([{ id: 'x', text: 'Name a player', when: 'lately', answers }]).some(e => /timeline/.test(e)));
});

test('variants and lazily loaded prompts keep the timeline', async () => {
  const v = variantOf({ id: 'x', text: 'Name a player', when: 'since 2000', answers }, 's:B');
  assert.equal(v.when, 'since 2000');
  const files = {
    'data/index.json': { genres: [{ id: 'g', name: 'G', manifest: 'genres/g.manifest.json' }] },
    'data/genres/g.manifest.json': { prompts: [{ id: 'gen-a', text: 'Name a player who has played for A', when: 'all-time', chunk: 'genres/g/0.json', variants: ['s:B'] }] },
  };
  const bank = await loadBank(async p => files[p]);
  assert.ok(bank.length === 2 && bank.every(p => p.when === 'all-time'));
});
