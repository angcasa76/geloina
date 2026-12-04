import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rankTiers, nameAliases, mergeAnswers } from '../tools/lib/lists.mjs';
import { parseCsv, buildNbaPrompts } from '../tools/build-nba.mjs';

test('rank tiers: exactly one One in a Gelo (the rarest), the rest spread out', () => {
  const ORDER = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  for (const n of [20, 37, 312, 5000, 28000]) {
    const t = rankTiers(n);
    assert.equal(t.length, n);
    assert.equal(t[0], 'alex');
    assert.equal(t[n - 1], 'gelo');
    assert.equal(t.filter(x => x === 'gelo').length, 1, `n=${n}`);
    for (const k of ['alex', 'meelad', 'niall', 'ryan']) assert.ok(t.includes(k), `${k} missing at n=${n}`);
    for (let i = 1; i < n; i++) assert.ok(ORDER.indexOf(t[i]) >= ORDER.indexOf(t[i - 1]));
  }
  const t = rankTiers(312);
  const c = k => t.filter(x => x === k).length;
  assert.ok(c('alex') >= 3 && c('alex') < c('meelad') && c('meelad') < c('niall'), JSON.stringify(['alex', 'meelad', 'niall', 'ryan'].map(c)));
  assert.ok(c('ryan') < 0.7 * 312);
});

test('name aliases drop suffixes and accents are left to the matcher', () => {
  assert.deepEqual(nameAliases('Gary Trent Jr.'), ['Gary Trent']);
  assert.deepEqual(nameAliases('Tim Hardaway Sr.'), ['Tim Hardaway']);
  assert.deepEqual(nameAliases('Marvin Bagley III'), ['Marvin Bagley']);
  assert.deepEqual(nameAliases('Jeremy Lin'), []);
});

test('answers with the same name merge, keeping the more famous tier and all aliases', () => {
  const out = mergeAnswers([
    { name: 'Mike James', tier: 'gelo' }, { name: 'Mike James', tier: 'ryan', aliases: ['MJ2'] }, { name: 'Gary Trent Jr.', tier: 'niall', aliases: ['Gary Trent'] },
    { name: 'Gary Trent Sr.', tier: 'gelo', aliases: ['Gary Trent'] },
  ]);
  assert.deepEqual(out.find(a => a.name === 'Mike James'), { name: 'Mike James', tier: 'ryan', aliases: ['MJ2'] });
  // a shared alias goes to the more famous player only
  assert.deepEqual(out.find(a => a.name === 'Gary Trent Jr.').aliases, ['Gary Trent']);
  assert.equal(out.find(a => a.name === 'Gary Trent Sr.').aliases, undefined);
});

test('csv parser handles quotes and commas', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y",2\n"say ""hi""",3\n'), [{ a: 'x, y', b: '2' }, { a: 'say "hi"', b: '3' }]);
});

test('NBA prompts: full team rosters with stars first, deep cuts kept', () => {
  const rows = [];
  const team = (season, abbr, name) => ({ season: String(season), lg: 'NBA', team: name, abbreviation: abbr });
  const abbrev = [team(2019, 'TOR', 'Toronto Raptors'), team(2027, 'TOR', 'Toronto Raptors'), team(2019, 'HOU', 'Houston Rockets')];
  const add = (season, id, player, tm, g, pts) => rows.push({ season: String(season), lg: 'NBA', player, player_id: id, team: tm, pos: 'G', g: String(g), pts: String(pts) });
  add(2019, 'leonaka01', 'Kawhi Leonard', 'TOR', 60, 1596);
  add(2019, 'linje01', 'Jeremy Lin', 'TOR', 23, 160);
  for (let i = 0; i < 30; i++) add(2019, `p${i}`, `Bench Guy ${String.fromCharCode(65 + i % 26)}${i}`, 'TOR', 5 + i, 10 + i);
  add(2027, 'barnesc01', 'Scottie Barnes', 'TOR', 70, 1500);
  const prompts = buildNbaPrompts({ totals: rows, abbrev, career: [], allstars: [], teams: [], awards: [], now: 2027 });
  const tor = prompts.find(p => p.text === 'Name a player who has played for the Toronto Raptors');
  assert.ok(tor, prompts.map(p => p.text).join('\n'));
  assert.equal(tor.when, 'all-time');
  assert.equal(tor.answers.length, 33);
  assert.ok(tor.answers.some(a => a.name === 'Jeremy Lin'));
  assert.equal(tor.answers.find(a => a.name === 'Kawhi Leonard').tier, 'alex');
  const cur = prompts.find(p => p.when === 'current');
  assert.ok(!cur || cur.answers.every(a => a.name === 'Scottie Barnes'));
});
