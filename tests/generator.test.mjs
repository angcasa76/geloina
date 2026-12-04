import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tierAnswers } from '../tools/generate-wikidata.mjs';
import { isValidWhen } from '../js/timeline.js';

test('generator tiers answers by fame and drops junk', () => {
  const rows = Array.from({ length: 50 }, (_, i) => ({ name: `Player ${i}`, links: 1000 - i, aliases: [`P${i}`, `Player ${i}`] }));
  rows.push({ name: 'Q12345', links: 5000, aliases: [] }, { name: 'Player 3', links: 1, aliases: [] });
  const a = tierAnswers(rows);
  assert.equal(a.length, 50);
  assert.equal(a[0].name, 'Player 0');
  assert.equal(a[0].tier, 'alex');
  assert.equal(a[49].tier, 'gelo');
  assert.deepEqual(a[0].aliases, ['P0']);
  for (const t of ['alex', 'meelad', 'niall', 'ryan', 'gelo']) assert.ok(a.some(x => x.tier === t));
});

test('rosters are not capped at a small number of players', () => {
  const rows = Array.from({ length: 600 }, (_, i) => ({ name: `P${i}`, links: 2000 - i, aliases: [] }));
  assert.equal(tierAnswers(rows).length, 600);
});

test('soccer leagues are the 13 kept ones, with the dropped leagues gone', async () => {
  const { SOCCER_LEAGUES } = await import('../tools/generate-wikidata.mjs');
  const names = SOCCER_LEAGUES.map(l => l[0]);
  assert.equal(names.length, 13);
  for (const keep of ['Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1', 'Major League Soccer', 'Saudi Pro League']) assert.ok(names.includes(keep), keep);
  for (const gone of ['J1 League', 'Liga MX', 'Argentine Primera División', 'Russian Premier League', 'Czech First League', 'Ekstraklasa',
    'Ukrainian Premier League', 'Swiss Super League', 'Danish Superliga', 'Super League Greece', 'Austrian Football Bundesliga', 'Scottish Premiership'])
    assert.ok(!names.includes(gone), gone);
});

test('weird and specific templates build varied prompts without the network', async () => {
  const { TEMPLATES } = await import('../tools/generate-wikidata.mjs');
  const offline = ['soccer-trophies', 'soccer-stadiums', 'pro-nationality', 'game-series', 'cuisine-dishes', 'animal-groups'];
  const texts = [];
  for (const name of offline) {
    const items = await TEMPLATES[name].items();
    assert.ok(items.length >= 8, name);
    for (const it of items) {
      assert.match(it.query, /SELECT[\s\S]*WHERE/);
      assert.match(it.key, /^[a-z0-9-]+$/);
      assert.ok(isValidWhen(it.when ?? TEMPLATES[name].when), `${name}: ${it.text} needs a timeline`);
      texts.push(it.text);
    }
    assert.equal(new Set(items.map(i => i.key)).size, items.length, `${name} keys unique`);
  }
  assert.ok(texts.includes('Name a club that has won the UEFA Champions League'));
  assert.ok(texts.includes('Name a Pokémon video game'));
});

test('every generator template states a timeline', async () => {
  const { TEMPLATES } = await import('../tools/generate-wikidata.mjs');
  for (const [name, t] of Object.entries(TEMPLATES)) assert.ok(isValidWhen(t.when), name);
});
