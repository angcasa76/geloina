import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDive, shareText, TIME_LIMIT_MS } from '../js/dive.js';
import { createStorage } from '../js/storage.js';

const tiers = ['gelo', 'ryan', 'niall', 'meelad', 'triston', 'alex'];
const mk = (i) => ({ id: 'p' + i, text: 'Prompt ' + i, answers: [
  { name: 'Australia', tier: 'alex' }, { name: 'Bhutan', tier: 'gelo' },
  ...Array.from({ length: 20 }, (_, k) => ({ name: `x${i}${k}`, tier: tiers[k % 6] })) ] });
const prompts = Array.from({ length: 7 }, (_, i) => mk(i));
function clock(t = 1_000_000) { const c = { t, now: () => c.t }; return c; }

test('time limit is 25 seconds', () => assert.equal(TIME_LIMIT_MS, 25000));

test('submit records elapsed ms and tier', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  d.start();
  c.t += 3000;
  const r = d.submit('australia');
  assert.equal(r.ms, 3000);
  assert.equal(r.tier.id, 'alex');
  assert.equal(d.current().index, 1);
});

test('remainingMs hits 0 and expire scores the pending text', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  d.start();
  d.setPending('australia');
  c.t = d.current().deadline + 1;
  assert.equal(d.remainingMs(), 0);
  const r = d.expire();
  assert.equal(r.tier.id, 'alex');
  assert.equal(r.ms, 25000);
});

test('expire with empty pending is a miss', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  d.start();
  c.t += 30000;
  assert.equal(d.expire().tier.id, 'miss');
});

test('submit after deadline is capped at 25000 ms', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  d.start();
  c.t += 40000;
  assert.equal(d.submit('bhutan').ms, 25000);
});

test('seven top-tier answers total 700 points and 7000 m', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  for (let i = 0; i < 7; i++) { d.start(); c.t += 1000; d.submit('bhutan'); }
  assert.equal(d.done(), true);
  const t = d.totals();
  assert.equal(t.points, 700);
  assert.equal(t.meters, 7000);
  assert.equal(t.timeMs, 7000);
});

test('resume from toJSON keeps index, deadline and results', () => {
  const c = clock();
  const d = createDive({ mode: 'daily', date: '2026-12-02', prompts, now: c.now });
  d.start(); c.t += 2000; d.submit('australia');
  d.start(); d.setPending('bhut');
  const saved = JSON.parse(JSON.stringify(d.toJSON()));
  const d2 = createDive({ mode: 'daily', prompts, now: c.now, saved });
  assert.equal(d2.current().index, 1);
  assert.equal(d2.current().deadline, d.current().deadline);
  assert.equal(d2.results().length, 1);
  assert.equal(d2.pending(), 'bhut');
});

test('daily keeps its start date after Toronto midnight', () => {
  const c = clock(Date.parse('2026-12-03T04:59:00Z'));
  const d = createDive({ mode: 'daily', date: '2026-12-02', prompts, now: c.now });
  c.t = Date.parse('2026-12-03T06:00:00Z');
  assert.equal(d.toJSON().date, '2026-12-02');
});

test('shareText is plain text with 7 numbered lines and no emoji', () => {
  const c = clock();
  const d = createDive({ mode: 'daily', date: '2026-12-02', prompts, now: c.now });
  for (let i = 0; i < 7; i++) { d.start(); c.t += 1000; d.submit(i % 2 ? 'bhutan' : 'nope'); }
  const s = shareText(d);
  assert.match(s, /^Geloina Daily 2026-12-02: 3,000 m \(300 pts\)/);
  assert.match(s, /\n1\. Miss, 0 m/);
  assert.match(s, /\n2\. One in a Gelo, 1,000 m/);
  assert.equal(s.split('\n').filter(l => /^\d\. /.test(l)).length, 7);
  assert.equal(/\p{Extended_Pictographic}/u.test(s), false);
});

test('storage falls back when localStorage throws', () => {
  const st = createStorage({ get localStorage() { throw new Error('denied'); } });
  assert.deepEqual(st.get('x', { a: 1 }), { a: 1 });
  st.set('x', 5); // must not throw
  const mem = {}; const ok = createStorage({ localStorage: { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } } });
  ok.set('k', { n: 2 });
  assert.deepEqual(ok.get('k', null), { n: 2 });
});

test('a wrong attempt keeps the prompt open and is remembered', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  d.start();
  c.t += 2000;
  const a = d.attempt('banana');
  assert.equal(a.done, false);
  assert.equal(d.current().index, 0);
  assert.deepEqual(d.wrongs(), ['banana']);
  c.t += 3000;
  const b = d.attempt('bhutan');
  assert.equal(b.done, true);
  assert.equal(b.result.tier.id, 'gelo');
  assert.equal(b.result.ms, 5000);
  assert.deepEqual(b.result.wrong, ['banana']);
  assert.equal(d.current().index, 1);
  assert.deepEqual(d.wrongs(), []);
});

test('empty attempts are ignored', () => {
  const d = createDive({ mode: 'unlimited', prompts, now: clock().now });
  d.start();
  assert.equal(d.attempt('   ').done, false);
  assert.deepEqual(d.wrongs(), []);
});

test('expiry after only wrong attempts is a miss that lists them', () => {
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now });
  d.start();
  d.attempt('banana'); d.attempt('apple');
  c.t += 26000;
  const r = d.expire();
  assert.equal(r.tier.id, 'miss');
  assert.deepEqual(r.wrong, ['banana', 'apple']);
});

test('wrong attempts survive a resume', () => {
  const c = clock();
  const d = createDive({ mode: 'daily', date: '2026-12-02', prompts, now: c.now });
  d.start(); d.attempt('banana');
  const d2 = createDive({ mode: 'daily', prompts, now: c.now, saved: JSON.parse(JSON.stringify(d.toJSON())) });
  assert.deepEqual(d2.wrongs(), ['banana']);
});

test('a typo is not accepted straight away: the dive suggests the corrected answer to confirm', async () => {
  const { createDive } = await import('../js/dive.js');
  const tiers = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  const prompt = { id: 'p', text: 'Name a player', surnames: true, answers: Array.from({ length: 20 }, (_, i) => ({ name: i === 3 ? 'Jeremy Lin' : `Player Number${i}`, tier: tiers[i % 5] })) };
  let t = 0;
  const d = createDive({ mode: 'unlimited', prompts: [prompt], now: () => t });
  d.start();
  const a = d.attempt('Jermey Lin');
  assert.equal(a.done, false);
  assert.equal(a.suggest, 'Jeremy Lin');
  assert.deepEqual(d.wrongs(), []);
  assert.equal(d.attempt('Lni').suggest, undefined); // under 4 letters: exact only
  const b = d.attempt('Jeremy Lin');
  assert.equal(b.done, true);
  assert.equal(b.result.answerName, 'Jeremy Lin');
});

test('a correctly spelled unique surname is accepted straight away, like a full name', async () => {
  const { createDive } = await import('../js/dive.js');
  const tiers = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  const prompt = { id: 'p', text: 'Name a player', surnames: true, answers: Array.from({ length: 20 }, (_, i) => ({ name: i === 3 ? 'Jeremy Lin' : `Player Number${i}`, tier: tiers[i % 5] })) };
  const d = createDive({ mode: 'unlimited', prompts: [prompt], now: () => 0 });
  d.start();
  const a = d.attempt('Lin');
  assert.equal(a.done, true);
  assert.equal(a.result.answerName, 'Jeremy Lin');
});

test('an unconfirmed typo left in the box when time runs out does not count', async () => {
  const { createDive } = await import('../js/dive.js');
  const prompt = { id: 'p', text: 'Name a player', answers: Array.from({ length: 20 }, (_, i) => ({ name: i === 3 ? 'Jeremy Lin' : `Player Number${i}`, tier: 'gelo' })) };
  let t = 0;
  const d = createDive({ mode: 'unlimited', prompts: [prompt], now: () => t });
  d.start();
  d.setPending('Jermey Lin');
  t = 30000;
  assert.equal(d.expire().accepted, false);
});

import { HARD_TIME_LIMIT_MS } from '../js/dive.js';

test('hard mode: 15 seconds and one guess', () => {
  assert.equal(HARD_TIME_LIMIT_MS, 15000);
  const c = clock();
  const d = createDive({ mode: 'unlimited', prompts, now: c.now, hard: true });
  assert.equal(d.hard, true);
  assert.equal(d.timeLimit, 15000);
  d.start();
  assert.equal(d.remainingMs(), 15000);
  const wrong = d.attempt('zzzz');
  assert.equal(wrong.done, true, 'a wrong guess ends the prompt');
  assert.equal(wrong.result.tier.id, 'miss');
  assert.deepEqual(wrong.result.wrong, ['zzzz']);
  d.start();
  assert.equal(d.attempt('bhutan').result.tier.id, 'gelo');
});

test('hard mode survives save and resume; normal dives stay normal', () => {
  const d = createDive({ mode: 'unlimited', prompts, hard: true });
  const back = createDive({ mode: 'unlimited', prompts, saved: d.toJSON() });
  assert.equal(back.hard, true);
  assert.equal(createDive({ mode: 'unlimited', prompts }).hard, false);
  assert.equal(createDive({ mode: 'unlimited', prompts }).timeLimit, 25000);
});

import { resultScore } from '../js/tiers.js';

test('a hint gives the first letter of an uncommon answer, once per prompt', () => {
  const d = createDive({ mode: 'unlimited', prompts, rng: () => 0 });
  d.start();
  const h = d.hint();
  assert.ok(/^[A-Z0-9]$/.test(h.letter), h.letter);
  assert.ok(['meelad', 'niall', 'ryan'].includes(h.tierId), h.tierId);
  assert.deepEqual(d.hint(), h, 'asking again shows the same hint');
  assert.ok(d.hinted());
  const r = d.attempt('bhutan').result;
  assert.equal(r.hint, true);
  assert.ok(!d.hinted(), 'the next prompt starts fresh');
});

test('a hinted answer is worth half', () => {
  assert.deepEqual(resultScore({ tierId: 'gelo' }), { points: 100, meters: 1000 });
  assert.deepEqual(resultScore({ tierId: 'gelo', hint: true }), { points: 50, meters: 500 });
  assert.deepEqual(resultScore({ tierId: 'triston', hint: true }), { points: 8, meters: 75 });
  assert.deepEqual(resultScore({ tierId: 'miss', hint: true }), { points: 0, meters: 0 });
  const d = createDive({ mode: 'unlimited', prompts });
  d.start(); d.hint(); d.attempt('bhutan');
  assert.deepEqual(d.totals().points, 50);
});

test('no hints in Hard mode', () => {
  const d = createDive({ mode: 'unlimited', prompts, hard: true });
  d.start();
  assert.equal(d.hint(), null);
});
