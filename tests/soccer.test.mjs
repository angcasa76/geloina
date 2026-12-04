import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanClub, goodAliases, buildSoccerPrompts } from '../tools/build-soccer.mjs';

test('club names drop F.C. and noisy nicknames are filtered', () => {
  assert.equal(cleanClub('West Ham United F.C.'), 'West Ham United');
  assert.equal(cleanClub('FC Barcelona'), 'Barcelona');
  assert.equal(cleanClub('Real Madrid CF'), 'Real Madrid');
  assert.deepEqual(goodAliases('West Ham United', ['United', 'WHU', 'The Hammers', 'West Ham'], { club: true }), ['The Hammers', 'West Ham']);
  assert.deepEqual(goodAliases('Pelé', ['Edson Arantes do Nascimento', 'O Rei', 'Judilson Mamadu Tuncará Gomes', 'Pele']), []);
  assert.deepEqual(goodAliases('Thierry Henry', ['Thierry Daniel Henry', 'Titi', 'Big Bad Wolf']), ['Thierry Daniel Henry', 'Titi']);
});

test('soccer prompts: club rosters, positions, both-clubs and stars first', () => {
  const leagueClubs = { Q9448: [{ club: 'x/Q1', name: 'Arsenal F.C.', links: '120', alts: 'Gunners|The Arsenal', cols: 'red|white' }, { club: 'x/Q2', name: 'Chelsea F.C.', links: '110', alts: '', cols: 'blue' }] };
  const mk = (i, club, links, pos = 'x/Q280658') => ({ p: `x/P${i}`, name: `Player ${i}`, links: String(links), alts: '', poss: pos, cits: 'x/Q142' });
  const clubPlayers = { Q1: Array.from({ length: 30 }, (_, i) => mk(i, 'Q1', 10 + i)), Q2: Array.from({ length: 25 }, (_, i) => mk(i + 20, 'Q2', 5)) };
  clubPlayers.Q1.push({ p: 'x/P99', name: 'Thierry Henry', links: '90', alts: 'Titi', poss: 'x/Q280658', cits: 'x/Q142' });
  const prompts = buildSoccerPrompts({ leagueClubs, clubPlayers, curated: { 'thierry henry': 'alex' } });
  const ars = prompts.find(p => p.id === 'gen-soccer-club-q1');
  assert.equal(ars.text, 'Name a player who has played for Arsenal');
  assert.equal(ars.answers[0].name, 'Thierry Henry');
  const both = prompts.find(p => p.id === 'gen-soccer-both-q1-q2');
  assert.ok(!both, 'fewer than 20 shared players means no prompt');
  assert.ok(prompts.find(p => p.id === 'gen-soccer-player').broad);
  assert.ok(!prompts.find(p => p.id === 'gen-soccer-pos-forward').broad);
  assert.ok(prompts.find(p => p.id === 'gen-soccer-nation-q142'));
});
