import { test } from 'node:test';
import assert from 'node:assert/strict';
import { franchiseOf, buildNflPrompts } from '../tools/build-nfl.mjs';

test('team codes map to today\'s franchises across moves and renames', () => {
  assert.equal(franchiseOf('OAK', 1990), 'LV');
  assert.equal(franchiseOf('RAI', 1990), 'LV');
  assert.equal(franchiseOf('BAL', 1975), 'IND');
  assert.equal(franchiseOf('BAL', 2005), 'BAL');
  assert.equal(franchiseOf('HOU', 1990), 'TEN');
  assert.equal(franchiseOf('HOU', 2010), 'HOU');
  assert.equal(franchiseOf('STL', 1980), 'ARI');
  assert.equal(franchiseOf('STL', 2000), 'LA');
  assert.equal(franchiseOf('RAM', 1980), 'LA');
  assert.equal(franchiseOf('SD', 2000), 'LAC');
  assert.equal(franchiseOf('BOS', 1965), 'NE');
  assert.equal(franchiseOf('TEX', 1961), 'KC');
  assert.equal(franchiseOf('CLE', 1925), null);
  assert.equal(franchiseOf('GB', 1930), 'GB');
});

test('NFL prompts: whole franchise history, stars first, practice squad left out', () => {
  const rows = [];
  const add = (season, team, name, pos, status = 'ACT', id = '') => rows.push({ season: String(season), team, full_name: name, position: pos, status, gsis_id: id, college: 'Alabama' });
  add(1985, 'RAI', 'Marcus Allen', 'RB');
  add(2021, 'LV', 'Derek Carr', 'QB', 'ACT', '00-1');
  add(2021, 'LV', 'Practice Guy', 'WR', 'DEV', '00-2');
  for (let i = 0; i < 25; i++) add(1995 + (i % 20), 'OAK', `Depth Player ${i}`, 'OL');
  const prompts = buildNflPrompts({ rows, players: [], stats: [], curated: { 'marcus allen': 'alex' }, now: 2026 });
  const lv = prompts.find(p => p.id === 'gen-nfl-team-lv');
  assert.ok(lv, prompts.map(p => p.id).join(' '));
  assert.match(lv.text, /Raiders/);
  assert.equal(lv.answers[0].name, 'Marcus Allen');
  assert.ok(lv.answers.some(a => a.name === 'Derek Carr'));
  assert.ok(!lv.answers.some(a => a.name === 'Practice Guy'));
  assert.ok(lv.surnames);
});

test('negative fantasy points never push a bench player to the top', () => {
  const rows = [];
  for (let i = 0; i < 25; i++) rows.push({ season: '2010', team: 'BUF', full_name: `Player ${i}`, position: 'WR', status: 'ACT', gsis_id: `id${i}` });
  rows.push({ season: '2010', team: 'BUF', full_name: 'Bust Punter', position: 'P', status: 'ACT', gsis_id: 'bust' });
  const stats = [{ season_type: 'REG', player_id: 'bust', fantasy_points_ppr: '-3' }, { season_type: 'REG', player_id: 'id7', fantasy_points_ppr: '300' }];
  const p = buildNflPrompts({ rows, players: [], stats, curated: {}, now: 2026 }).find(x => x.id === 'gen-nfl-team-buf');
  assert.equal(p.answers[0].name, 'Player 7');
  assert.notEqual(p.answers[1].name, 'Bust Punter');
});
