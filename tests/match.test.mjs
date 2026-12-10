import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, MISS, tierById } from '../js/tiers.js';
import { normalize } from '../js/normalize.js';
import { buildMatcher, matchAnswer } from '../js/match.js';

const prompt = {
  id: 'fixture-countries', text: 'Name a country',
  answers: [
    { name: 'Australia', tier: 'alex' },
    { name: 'Netherlands', aliases: ['Holland'], tier: 'ryan' },
    { name: "Côte d'Ivoire", aliases: ['Ivory Coast'], tier: 'gelo' },
    { name: 'Chad', tier: 'niall' },
  ],
  reject: ['austria'],
};
const m = buildMatcher(prompt);

test('tier points are exact', () => {
  assert.deepEqual(TIERS.map(t => t.points), [100, 85, 60, 30, 15, 10]);
  assert.deepEqual(TIERS.map(t => t.meters), [1000, 850, 600, 300, 150, 100]);
  assert.equal(tierById('triston').subtitle, undefined);
  assert.equal(MISS.points, 0);
});

test('normalize strips accents, punctuation, articles', () => {
  assert.equal(normalize("  The Côte-d'Ivoire! "), 'cote divoire');
});

test('alias accepted as corrected', () => {
  const r = matchAnswer(m, 'holland');
  assert.equal(r.accepted, true);
  assert.equal(r.answer.name, 'Netherlands');
  assert.equal(r.tier.id, 'ryan');
  assert.equal(r.corrected, true);
});

test('exact accepted uncorrected', () => {
  const r = matchAnswer(m, 'australia');
  assert.equal(r.accepted, true);
  assert.equal(r.corrected, false);
});

test('typo accepted as corrected', () => {
  const r = matchAnswer(m, 'austrailia');
  assert.equal(r.accepted, true);
  assert.equal(r.answer.name, 'Australia');
  assert.equal(r.corrected, true);
});

test('reject list near-miss is not accepted', () => {
  assert.equal(matchAnswer(m, 'austria').accepted, false);
});

test('words under 4 letters need an exact match; from 4 letters a typo is suggested', () => {
  const short = buildMatcher({ answers: [{ name: 'Chad', tier: 'alex' }, { name: 'Iraq', tier: 'alex' }, { name: 'Oman', tier: 'alex' }, { name: 'UK', tier: 'alex' }] });
  assert.equal(matchAnswer(short, 'ku').accepted, false);
  assert.equal(matchAnswer(short, 'chad').fuzzy, undefined);
  const r = matchAnswer(short, 'chda');
  assert.equal(r.answer.name, 'Chad');
  assert.equal(r.fuzzy, true);
});

test('plural variant accepted', () => {
  assert.equal(matchAnswer(m, 'ivory coasts').accepted, true);
});

test('empty input is a miss', () => {
  const r = matchAnswer(m, '   ');
  assert.equal(r.accepted, false);
  assert.equal(r.tier, MISS);
});

test('tie between two answers is rejected', () => {
  const m2 = buildMatcher({ id: 't', text: 't', answers: [
    { name: 'Mali', tier: 'alex' }, { name: 'Malta', tier: 'alex' },
    { name: 'Lesotho', tier: 'gelo' }, { name: 'Lesothos', tier: 'gelo' } ] });
  assert.equal(matchAnswer(m2, 'malt').accepted, false);
  // 'lesothx' is 1 edit from Lesotho and 2 from Lesothos -> unique closest, accepted
  assert.equal(matchAnswer(m2, 'lesothx').answer.name, 'Lesotho');
});

test('ties at equal distance across different answers rejected (long words)', () => {
  const m3 = buildMatcher({ id: 't', text: 't', answers: [
    { name: 'Slovenia', tier: 'alex' }, { name: 'Slovakia', tier: 'alex' } ] });
  assert.equal(matchAnswer(m3, 'slovakiya').answer.name, 'Slovakia');
  assert.equal(matchAnswer(m3, 'slovxnia').answer.name, 'Slovenia');
  assert.equal(matchAnswer(m3, 'slovaxia').answer.name, 'Slovakia');
  assert.equal(matchAnswer(m3, 'slovania').accepted, false); // 1 edit from both -> tie
});

test('generic words are optional on both sides', () => {
  const g = buildMatcher({ id: 'd', text: 'Name a desert', generic: ['desert'], answers: [
    { name: 'Atacama', tier: 'gelo' }, { name: 'Gobi', aliases: ['Gobi Desert'], tier: 'ryan' },
    { name: 'Painted Desert', tier: 'gelo' } ] });
  assert.equal(matchAnswer(g, 'atacama desert').answer.name, 'Atacama');
  assert.equal(matchAnswer(g, 'the gobi').answer.name, 'Gobi');
  assert.equal(matchAnswer(g, 'painted').answer.name, 'Painted Desert');
  assert.equal(matchAnswer(g, 'atacamma desert').answer.name, 'Atacama');
  assert.equal(matchAnswer(g, 'desert').accepted, false);
});

test('multi-word generic phrase strips', () => {
  const g = buildMatcher({ id: 'i', text: 'Name an island', generic: ['isle of', 'island'], answers: [
    { name: 'Isle of Man', tier: 'gelo' }, { name: 'Prince Edward Island', aliases: ['PEI'], tier: 'gelo' } ] });
  assert.equal(matchAnswer(g, 'man').answer.name, 'Isle of Man');
  assert.equal(matchAnswer(g, 'prince edward').answer.name, 'Prince Edward Island');
});

test('plus and sharp symbols are kept as words', () => {
  assert.equal(normalize('C++'), 'c plus plus');
  assert.equal(normalize('C#'), 'c sharp');
  assert.equal(normalize('Disney+'), 'disney plus');
  const g = buildMatcher({ id: 'p', text: 'Name a programming language', answers: [
    { name: 'C', tier: 'meelad' }, { name: 'C++', aliases: ['cpp'], tier: 'meelad' }, { name: 'C#', aliases: ['C sharp'], tier: 'meelad' } ] });
  assert.equal(matchAnswer(g, 'c++').answer.name, 'C++');
  assert.equal(matchAnswer(g, 'c#').answer.name, 'C#');
  assert.equal(matchAnswer(g, 'c').answer.name, 'C');
});

test('people prompts accept a unique surname alone, never an ambiguous one', async () => {
  const { buildMatcher, matchAnswer } = await import('../js/match.js');
  const answers = [{ name: 'Jeremy Lin', tier: 'niall' }, { name: 'Vince Carter', tier: 'alex' }, { name: 'Anthony Carter', tier: 'gelo' }, { name: 'Gary Trent Jr.', tier: 'niall' }];
  const m = buildMatcher({ answers, surnames: true });
  assert.equal(matchAnswer(m, 'Lin').answer?.name, 'Jeremy Lin');
  assert.equal(matchAnswer(m, 'trent').answer?.name, 'Gary Trent Jr.');
  // shared surname: never accepted outright, only a suggestion of the clearly better known player
  const carter = matchAnswer(m, 'Carter');
  assert.equal(carter.answer.name, 'Vince Carter');
  assert.equal(carter.fuzzy, true);
  const states = buildMatcher({ answers: [{ name: 'New Mexico', tier: 'alex' }, { name: 'Ohio', tier: 'alex' }] });
  assert.equal(matchAnswer(states, 'Mexico').accepted, false);
});

test('names are matched the same way whatever form they take', () => {
  const answers = [
    { name: 'Lionel Messi', tier: 'alex' }, { name: 'Luka Dončić', tier: 'alex' }, { name: 'Neymar', tier: 'alex' },
    { name: 'Larry Nance Jr.', tier: 'niall' }, { name: 'Patrick Mahomes', tier: 'alex' }, { name: 'Virgil van Dijk', tier: 'alex' },
    { name: 'Joe van Dijk', tier: 'gelo' }, { name: 'Virgil Smith', tier: 'gelo' }, { name: 'Mike James', tier: 'alex' }, { name: 'LeBron James', tier: 'alex' },
    { name: 'Lionel Mesa', tier: 'gelo' },
  ];
  const m = buildMatcher({ answers, surnames: true });
  const exact = (s, name) => { const r = matchAnswer(m, s); assert.equal(r.answer?.name, name, s); assert.equal(r.fuzzy, undefined, s); };
  const suggest = (s, name) => { const r = matchAnswer(m, s); assert.equal(r.answer?.name, name, s); assert.equal(r.fuzzy, true, s); };
  // spelled right: accepted, whether full name, surname, accents or a Jr./II
  exact('Doncic', 'Luka Dončić');
  exact('Dončić', 'Luka Dončić');
  exact('messi', 'Lionel Messi');
  exact('Neymar Jr', 'Neymar');
  exact('Patrick Mahomes II', 'Patrick Mahomes');
  exact('larry nance', 'Larry Nance Jr.');
  // spelled wrong: always a suggestion, including short surnames and with no plural tricks
  suggest('Mesi', 'Lionel Messi');
  suggest('Lebron Jame', 'LeBron James');
  suggest('Luka Doncix', 'Luka Dončić');
  // shared names suggest the better known player
  suggest('van dijk', 'Virgil van Dijk');
  suggest('virgil', 'Virgil van Dijk');
  suggest('vandijk', 'Virgil van Dijk');
  // equally well known: no guess
  assert.equal(matchAnswer(m, 'james').accepted, false);
});
