import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildUfcPrompts, boutFighters } from '../tools/build-ufc.mjs';

test('bout names split into the two fighters and their results', () => {
  assert.deepEqual(boutFighters({ BOUT: 'Jon Jones vs. Stipe Miocic', OUTCOME: 'W/L' }), [['Jon Jones', 'W'], ['Stipe Miocic', 'L']]);
  assert.deepEqual(boutFighters({ BOUT: 'A vs. B', OUTCOME: 'D/D' }), [['A', 'D'], ['B', 'D']]);
});

test('UFC prompts: every fighter, champions from title bout wins, nicknames accepted', () => {
  const events = [{ EVENT: 'UFC 309: Jones vs. Miocic', DATE: 'November 16, 2024' }, { EVENT: 'UFC 1', DATE: 'November 12, 1993' }];
  const fights = [{ EVENT: 'UFC 309: Jones vs. Miocic ', BOUT: 'Jon Jones vs. Stipe Miocic', OUTCOME: 'W/L', WEIGHTCLASS: 'UFC Heavyweight Title Bout' }];
  const fighters = [{ FIRST: 'Jon', LAST: 'Jones', NICKNAME: 'Bones' }, { FIRST: 'Stipe', LAST: 'Miocic', NICKNAME: '' }];
  for (let i = 0; i < 24; i++) {
    fights.push({ EVENT: 'UFC 1', BOUT: `Fighter ${i}a vs. Fighter ${i}b`, OUTCOME: 'W/L', WEIGHTCLASS: 'Heavyweight Bout' });
    fighters.push({ FIRST: 'Fighter', LAST: `${i}a`, NICKNAME: '' }, { FIRST: 'Fighter', LAST: `${i}b`, NICKNAME: '' });
  }
  const prompts = buildUfcPrompts({ events, fights, fighters, curated: { 'jon jones': 'alex' }, now: 2026 });
  const any = prompts.find(p => p.id === 'gen-ufc-any');
  assert.equal(any.answers.length, 50);
  assert.equal(any.answers[0].name, 'Jon Jones');
  assert.deepEqual(any.answers[0].aliases, ['Bones']);
  const hw = prompts.find(p => p.id === 'gen-ufc-class-heavyweight');
  assert.equal(hw.answers.length, 50);
});

test('light heavyweight bouts are not counted as heavyweight', () => {
  const events = [{ EVENT: 'UFC 1', DATE: 'November 12, 2020' }];
  const fights = [], fighters = [];
  for (let i = 0; i < 12; i++) {
    fights.push({ EVENT: 'UFC 1', BOUT: `L${i}a vs. L${i}b`, OUTCOME: 'W/L', WEIGHTCLASS: 'Light Heavyweight Bout' });
    fights.push({ EVENT: 'UFC 1', BOUT: `H${i}a vs. H${i}b`, OUTCOME: 'W/L', WEIGHTCLASS: 'UFC Interim Heavyweight Title Bout' });
  }
  const prompts = buildUfcPrompts({ events, fights, fighters, now: 2026 });
  assert.equal(prompts.find(p => p.id === 'gen-ufc-class-heavyweight').answers.length, 24);
  assert.equal(prompts.find(p => p.id === 'gen-ufc-class-light-heavyweight').answers.length, 24);
});
