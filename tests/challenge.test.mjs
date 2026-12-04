import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeChallenge, decodeChallenge, compareChallenge } from '../js/challenge.js';

const ids = ['geo-capital', 'gen-nba-team-raptors~s:J', 'food-dish', 'sci-cloud', 'x5', 'x6', 'x7'];
const results = [{ tierId: 'gelo' }, { tierId: 'alex', hint: true }, { tierId: 'miss' }, { tierId: 'ryan' }, { tierId: 'niall' }, { tierId: 'meelad' }, { tierId: 'triston' }];

test('a challenge code round-trips prompts, name, results and hard mode', () => {
  const code = encodeChallenge({ ids, name: 'Gel', results, hard: true });
  assert.match(code, /^[A-Za-z0-9_-]+$/, 'safe to paste in a link');
  const c = decodeChallenge(code);
  assert.deepEqual(c.ids, ids);
  assert.equal(c.name, 'Gel');
  assert.equal(c.hard, true);
  assert.deepEqual(c.results, results.map(r => ({ tierId: r.tierId, hint: !!r.hint })));
});

test('codes are read from pasted links and messages too', () => {
  const code = encodeChallenge({ ids, name: 'Gel', results });
  assert.deepEqual(decodeChallenge(`https://x.github.io/geloina/?c=${code}`).ids, ids);
  assert.deepEqual(decodeChallenge(`Beat me! Code: ${code}  `).ids, ids);
});

test('garbage is rejected, not thrown', () => {
  for (const bad of ['', 'hello', '!!!', 'eyJ2Ijo5fQ']) assert.equal(decodeChallenge(bad), null, bad);
});

test('names are cleaned and capped', () => {
  const c = decodeChallenge(encodeChallenge({ ids, name: '<b>A very very long nickname indeed</b>', results }));
  assert.ok(c.name.length <= 16 && !/[<>]/.test(c.name), c.name);
});

test('comparing two routes picks the longer distance', () => {
  const mine = results.map(r => ({ ...r, tierId: 'gelo', hint: false }));
  const cmp = compareChallenge(mine, decodeChallenge(encodeChallenge({ ids, name: 'Gel', results })).results);
  assert.equal(cmp.winner, 'me');
  assert.equal(cmp.me, 7000);
  assert.equal(cmp.them, 1000 + 50 + 0 + 850 + 600 + 300 + 150);
  assert.equal(compareChallenge(results, results).winner, 'tie');
  assert.equal(cmp.rounds.length, 7);
  assert.deepEqual(cmp.rounds[2], { me: 1000, them: 0, winner: 'me' });
});
