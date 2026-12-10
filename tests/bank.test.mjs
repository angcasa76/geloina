import { test } from 'node:test';
import assert from 'node:assert/strict';
import { torontoDate, pickDaily, createUnlimitedPicker, validateBank, loadBank, categoryOf } from '../js/bank.js';

const tiers = ['gelo', 'ryan', 'niall', 'meelad', 'triston', 'alex'];
function mkPrompt(id, genre, n = 24) {
  return { id, genre, text: `Name a ${id}`, when: "all-time", answers: Array.from({ length: n }, (_, i) => ({ name: `${id} answer ${i}`, tier: tiers[i % 6] })) };
}
const genres = ['geo', 'sci', 'food', 'sport', 'music'];
const bank = genres.flatMap(g => Array.from({ length: 6 }, (_, i) => mkPrompt(`${g}-${i}`, g)));

test('torontoDate rolls over at Toronto midnight', () => {
  assert.equal(torontoDate(new Date('2026-12-03T04:59:00Z')), '2026-12-02');
  assert.equal(torontoDate(new Date('2026-12-03T05:00:00Z')), '2026-12-03');
  assert.equal(torontoDate(new Date('2026-07-01T03:59:00Z')), '2026-06-30'); // EDT
});

test('pickDaily is deterministic, 7 unique, varies by date, spans genres', () => {
  const a = pickDaily(bank, '2026-12-02').map(p => p.id);
  const b = pickDaily([...bank].reverse(), '2026-12-02').map(p => p.id);
  const c = pickDaily(bank, '2026-12-03').map(p => p.id);
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, 7);
  assert.notDeepEqual(a, c);
  const counts = {};
  for (const id of a) { const g = id.split('-')[0]; counts[g] = (counts[g] || 0) + 1; }
  assert.ok(Object.values(counts).every(n => n <= 2));
});

test('unlimited picker cycles the whole bank before repeating', () => {
  const p = createUnlimitedPicker(bank, []);
  const seen = [];
  for (let i = 0; i < 4; i++) seen.push(...p.next(7).map(x => x.id));
  assert.equal(new Set(seen).size, 28);
  const more = p.next(7).map(x => x.id); // 2 left, then fresh cycle
  assert.equal(new Set(more).size, 7);
  const firstTwo = more.slice(0, 2);
  assert.ok(firstTwo.every(id => !seen.includes(id)));
});

test('unlimited picker respects previously seen ids', () => {
  const unseen = genres.map(g => `${g}-5`);
  const p = createUnlimitedPicker(bank, bank.map(x => x.id).filter(id => !unseen.includes(id)));
  const ids = p.next(5).map(x => x.id);
  assert.deepEqual(ids.sort(), [...unseen].sort());
});

test('a dive has one prompt per category, and every sport counts as one', () => {
  const many = Array.from({ length: 12 }, (_, g) => Array.from({ length: 4 }, (_, i) => mkPrompt(`g${g}-${i}`, `g${g}`))).flat();
  const all = [...many, mkPrompt('nba-a', 'nba'), mkPrompt('gen-nba-team-x', 'gen-nba'), mkPrompt('gen-nfl-x', 'gen-nfl'),
    mkPrompt('soc-x', 'gen-soccer'), mkPrompt('sport-x', 'sport'), { ...mkPrompt('odd-x', 'oddballs'), text: 'Name a player who has won NBA Finals MVP' }];
  const group = categoryOf;
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']) {
    const g = pickDaily(all, d).map(group);
    assert.equal(new Set(g).size, 7, d);
  }
  const p = createUnlimitedPicker(all, [], () => 0.3);
  for (let k = 0; k < 8; k++) {
    const g = p.next(7).map(group);
    assert.equal(new Set(g).size, 7);
  }
});

test('when a genre has to repeat, the repeat is a general prompt', () => {
  const nba = [
    ...Array.from({ length: 10 }, (_, i) => mkPrompt(`gen-nba-team-${i}`, 'gen-nba')),
    mkPrompt('gen-nba-any', 'gen-nba'), mkPrompt('gen-nba-current', 'gen-nba'),
    { ...mkPrompt('nba-broad', 'nba'), broad: true },
  ];
  const all = [...nba, mkPrompt('geo-1', 'geo'), mkPrompt('sci-1', 'sci')];
  const general = new Set(['gen-nba-any', 'gen-nba-current', 'nba-broad']);
  const check = list => {
    const nbaIds = list.filter(p => p.genre.endsWith('nba')).map(p => p.id);
    assert.ok(nbaIds.filter(id => !general.has(id)).length <= 1, nbaIds.join(', '));
  };
  // 3 genres for 5 slots: the two extra NBA prompts are general ones
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) check(pickDaily(all, d, 5));
  // Unlimited prefers general prompts for the repeat while unseen ones remain...
  const p = createUnlimitedPicker(all, [], () => 0.6);
  check(p.next(5));
  // ...but never brings back a played prompt to do it: the rest of the pool comes first.
  const ids = [];
  for (let k = 0; k < 2; k++) ids.push(...p.next(5).map(x => x.id));
  assert.equal(new Set(ids).size, 10);
});

test('Unlimited with one category: 7 prompts a dive, none repeat until all are played', () => {
  const pool = [
    ...Array.from({ length: 30 }, (_, i) => mkPrompt(`gen-nba-team-${i}`, 'gen-nba')),
    mkPrompt('gen-nba-any', 'gen-nba'),
    ...Array.from({ length: 4 }, (_, i) => mkPrompt(`nba-${i}`, 'nba')),
  ];
  let seen = [];
  const ids = [];
  for (let d = 0; d < 5; d++) {
    const p = createUnlimitedPicker(pool, seen);
    const dive = p.next(7);
    assert.equal(dive.length, 7);
    ids.push(...dive.map(x => x.id));
    seen = p.seen();
  }
  assert.equal(new Set(ids).size, 35);
});

test('validateBank flags problems', () => {
  assert.deepEqual(validateBank(bank), []);
  const bad = [
    mkPrompt('dup', 'g'), mkPrompt('dup', 'g'),
    { ...mkPrompt('alias', 'g'), answers: [...mkPrompt('alias', 'g').answers, { name: 'X', aliases: ['alias answer 0'], tier: 'alex' }] },
    { ...mkPrompt('tier', 'g'), answers: [...mkPrompt('tier', 'g').answers, { name: 'Y', tier: 'bogus' }] },
    { ...mkPrompt('rej', 'g'), reject: ['rej answer 3'] },
    mkPrompt('few', 'g', 10),
    { ...mkPrompt('nogelo', 'g'), answers: mkPrompt('nogelo', 'g').answers.filter(a => a.tier !== 'gelo') },
  ];
  const errs = validateBank(bad).join('\n');
  assert.match(errs, /duplicate prompt id: dup/);
  assert.match(errs, /alias: .*alias answer 0/);
  assert.match(errs, /tier: unknown tier "bogus"/);
  assert.match(errs, /rej: answer also in reject list/);
  assert.match(errs, /few: only 10 answers/);
  assert.match(errs, /nogelo: missing tier gelo/);
});

test('loadBank reads index and tags genre', async () => {
  const files = {
    'data/index.json': { genres: [{ id: 'geo', name: 'Geography', file: 'genres/geo.json' }] },
    'data/genres/geo.json': [mkPrompt('geo-x', undefined)],
  };
  const out = await loadBank(async p => files[p]);
  assert.equal(out[0].genre, 'geo');
});

test('promptsFor returns saved prompts by id even after the bank changes', async () => {
  const { promptsFor } = await import('../js/bank.js');
  const ids = ['geo-1', 'sci-2'];
  const grown = [mkPrompt('new-1', 'x'), ...bank];
  assert.deepEqual(promptsFor(grown, ids).map(p => p.id), ids);
  assert.equal(promptsFor(grown, ['gone-1']), null);
});

test('letter variants are derived from big prompts', async () => {
  const { expandVariants } = await import('../js/bank.js');
  const filler = Array.from({ length: 300 }, (_, i) => ({ name: 'Q' + i.toString(36).padStart(4, 'q'), tier: 'gelo' }));
  const bs = Array.from({ length: 30 }, (_, i) => ({ name: 'B' + 'x'.repeat(i + 2), tier: ['ryan', 'niall', 'gelo'][i % 3] }));
  const base = { id: 'c', genre: 'geo', text: 'Name a country', broad: true, answers: [
    ...bs,
    { name: 'Netherlands', aliases: ['Holland', 'Nederland'], tier: 'alex' },
    ...Array.from({ length: 29 }, (_, i) => ({ name: 'N' + 'x'.repeat(i + 3), tier: 'gelo' })),
    ...filler,
  ] };
  const out = expandVariants([base]);
  const b = out.find(p => p.id === 'c~B');
  assert.ok(b, 'B variant');
  assert.equal(b.text, 'Name a country that starts with the letter B');
  assert.equal(b.family, 'c');
  assert.equal(b.answers.length, 30);
  // the subset is re-ranked on its own: obvious picks at the top, one One in a Gelo
  assert.equal(b.answers[0].tier, 'alex');
  assert.equal(b.answers.filter(a => a.tier === 'gelo').length, 1);
  // Netherlands keeps only aliases starting with N
  const n = out.find(p => p.id === 'c~N');
  assert.deepEqual(n.answers.find(a => a.name === 'Netherlands').aliases, ['Nederland']);
  assert.equal(out.find(p => p.id === 'c~Z'), undefined);
  assert.ok(out.some(p => p.id === 'c'));
});

test('a dive never has two prompts from the same family', () => {
  const fam = [];
  for (let i = 0; i < 10; i++) fam.push({ ...mkPrompt(`f~${i}`, 'g' + (i % 5)), family: 'f' });
  const big = [...fam, ...bank];
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) {
    const fams = pickDaily(big, d).map(p => p.family || p.id);
    assert.equal(new Set(fams).size, 7);
  }
  const p = createUnlimitedPicker(big, []);
  for (let k = 0; k < 5; k++) {
    const fams = p.next(7).map(x => x.family || x.id);
    assert.equal(new Set(fams).size, fams.length);
  }
});

test('big generated genres load as a manifest and fill in answers only when picked', async () => {
  const { hydrate } = await import('../js/bank.js');
  const big = mkPrompt('gen-x-1', undefined, 24);
  big.answers.push(...['Bam', 'Ben', 'Bob', 'Bud', 'Bea', 'Bix', 'Bo', 'Bree', 'Burt', 'Bill'].map(n => ({ name: n, tier: 'gelo' })));
  let fetched = 0;
  const files = {
    'data/index.json': { genres: [{ id: 'gen-x', name: 'Gen X', manifest: 'genres/gen-x.manifest.json' }] },
    'data/genres/gen-x.manifest.json': { prompts: [{ id: 'gen-x-1', text: big.text, chunk: 'genres/gen-x/0.json', letters: ['B'] }] },
    'data/genres/gen-x/0.json': [big],
  };
  const fetchJson = async p => { if (p.endsWith('0.json')) fetched++; return files[p]; };
  const bankOut = await loadBank(fetchJson);
  assert.deepEqual(bankOut.map(p => p.id), ['gen-x-1', 'gen-x-1~B']);
  assert.equal(bankOut[0].answers, null);
  assert.equal(fetched, 0);
  await hydrate(bankOut, fetchJson);
  assert.equal(fetched, 1);
  assert.equal(bankOut[0].answers.length, 34);
  assert.equal(bankOut[1].family, 'gen-x-1');
  assert.ok(bankOut[1].answers.every(a => a.name.startsWith('B')));
  assert.equal(bankOut[1].text, `${big.text} that starts with the letter B`);
});

test('a huge genre does not crowd out the others', () => {
  const huge = Array.from({ length: 1000 }, (_, i) => mkPrompt(`huge-${i}`, 'huge'));
  const small = Array.from({ length: 9 }, (_, g) => Array.from({ length: 8 }, (_, i) => mkPrompt(`s${g}-${i}`, `small${g}`))).flat();
  const all = [...huge, ...small];
  const p = createUnlimitedPicker(all, [], () => 0.42);
  let hugeCount = 0, total = 0;
  for (let k = 0; k < 10; k++) for (const q of p.next(7)) { total++; if (q.genre === 'huge') hugeCount++; }
  assert.ok(hugeCount / total < 0.25, `huge share ${hugeCount}/${total}`);
  const daily = pickDaily(all, '2026-12-05');
  assert.ok(daily.filter(q => q.genre === 'huge').length <= 1);
});

test('letter twists only go on broad prompts, never on top of another specific', async () => {
  const { variantKeys } = await import('../js/bank.js');
  const tiers = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  const names = ['Kazakhstan', 'Uzbekistan', 'Tajikistan', 'Zambia', 'Zimbabwe', 'Mozambique', 'Belize', 'Brazil', 'Venezuela', 'Tanzania', 'Greece', 'Morocco', 'Tennessee', 'Philippines'];
  const answers = Array.from({ length: 600 }, (_, i) => ({ name: names[i % names.length] + ' ' + 'Bkn'[i % 3] + i, tier: tiers[i % 5] }));
  const keys = variantKeys({ id: 'gen-nfl-any', broad: true, text: 'Name an NFL player', answers });
  assert.ok(keys.some(k => k.startsWith('s:')), keys.join(','));
  assert.ok(keys.includes('c:Z'), keys.join(','));
  assert.ok(keys.some(k => k.startsWith('e:')) || keys.includes('dbl'), keys.join(','));
  // a team roster is already specific: no letter twist on top
  assert.deepEqual(variantKeys({ id: 'gen-nfl-team-nyg', text: 'Name a player who has played for the New York Giants', answers }), []);
  // only prompts marked broad get twists (Krillion-style: countries, cities, animals, players...)
  assert.ok(variantKeys({ id: 'geo-country', broad: true, text: 'Name a country', answers }).length > 0);
  assert.deepEqual(variantKeys({ id: 'film-tv-sitcom', text: 'Name a sitcom', answers }), []);
  assert.deepEqual(variantKeys({ id: 'odd-halftime', text: 'Name a halftime performer', answers }), []);
  assert.deepEqual(variantKeys({ id: 'x', text: 'Name a rapper whose stage name starts with "Lil" or "Young"', answers }), []);
});

test('letter twists ignore generic words like "Stadium"', async () => {
  const { variantOf } = await import('../js/bank.js');
  const answers = Array.from({ length: 40 }, (_, i) => ({ name: `Stade ${i}`, tier: 'gelo' }))
    .concat(Array.from({ length: 40 }, (_, i) => ({ name: `Sam${i} Stadium`, tier: 'gelo' })));
  const v = variantOf({ id: 'st', text: 'Name a stadium', generic: ['stadium', 'stade'], answers }, 's:S');
  assert.ok(v.answers.every(a => a.name.startsWith('Sam')), JSON.stringify(v.answers.slice(0, 3)));
});

test('every prompt and every twist ends up with exactly one One in a Gelo, the rarest answer', async () => {
  const { expandVariants } = await import('../js/bank.js');
  const tiers = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  const answers = Array.from({ length: 400 }, (_, i) => ({ name: 'Bob' + String.fromCharCode(97 + (i % 26)) + i, tier: tiers[Math.min(4, Math.floor(i / 60))] }));
  answers.push({ name: 'Clever Pick', tier: 'triston' });
  const out = expandVariants([{ id: 'p', text: 'Name a person', answers }]);
  for (const p of out) {
    const gelos = p.answers.filter(a => a.tier === 'gelo');
    assert.equal(gelos.length, 1, p.id);
  }
  const base = out.find(p => p.id === 'p');
  assert.equal(base.answers.find(a => a.tier === 'gelo').name, 'Bobj399');
  assert.equal(base.answers.find(a => a.name === 'Clever Pick').tier, 'triston');
  assert.equal(base.answers[0].tier, 'alex');
});

test('compact chunk files (answers as short arrays) load the same as full ones', async () => {
  const { loadBank, hydrate } = await import('../js/bank.js');
  const { packPrompt } = await import('../js/pack.js');
  const tiers = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  const p = { id: 'gen-x', text: 'Name a thing', when: 'all-time', answers: Array.from({ length: 30 }, (_, i) => ({ name: `Thing ${i}`, tier: tiers[Math.min(4, i >> 3)], ...(i === 3 && { aliases: ['T3', 'Three'] }) })) };
  const files = {
    'data/index.json': { genres: [{ id: 'g', name: 'G', manifest: 'genres/g.manifest.json' }] },
    'data/genres/g.manifest.json': { prompts: [{ id: 'gen-x', text: p.text, when: p.when, chunk: 'genres/g/0.json', variants: [] }] },
    'data/genres/g/0.json': [packPrompt(p)],
  };
  assert.ok(JSON.stringify(packPrompt(p)).length < JSON.stringify(p).length * 0.7);
  const bank = await loadBank(async f => structuredClone(files[f]));
  await hydrate(bank, async f => structuredClone(files[f]));
  assert.equal(bank[0].answers.length, 30);
  assert.deepEqual(bank[0].answers.find(a => a.name === 'Thing 3').aliases, ['T3', 'Three']);
  assert.equal(bank[0].answers.filter(a => a.tier === 'gelo').length, 1);
});

test('twist wording reads like a normal prompt: examples dropped, notes kept at the end', async () => {
  const { variantText } = await import('../js/bank.js');
  assert.equal(variantText('Name a river (like the Nile)', 's:T'), 'Name a river that starts with the letter T');
  assert.equal(variantText('Name a band (a group, not a solo artist)', 'e:S'), 'Name a band that ends in the letter S (a group, not a solo artist)');
  assert.equal(variantText('Name a country', 'c:Z'), 'Name a country with the letter Z in its name');
  assert.equal(variantText('Name an NFL player', 'dbl'), 'Name an NFL player with a double letter in their name (like the LL in Allen)');
  assert.equal(variantText('Name a dog breed', 'short'), 'Name a dog breed with a name of five letters or fewer');
});

test('a dive has at most two letter-twist prompts', async () => {
  const { createUnlimitedPicker, pickDaily, expandVariants, mulberry32 } = await import('../js/bank.js');
  const tiers = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
  const bank = [];
  for (let g = 0; g < 8; g++) {
    const answers = Array.from({ length: 400 }, (_, i) => ({ name: String.fromCharCode(65 + (i % 26)) + 'x' + i, tier: tiers[i % 5] }));
    bank.push({ id: `p${g}`, genre: `g${g}`, text: `Name a thing ${g}`, when: 'timeless', broad: true, answers });
  }
  const all = expandVariants(bank);
  const picker = createUnlimitedPicker(all, [], mulberry32(3));
  for (let d = 0; d < 10; d++) assert.ok(picker.next(7).filter(p => p.family).length <= 2);
  assert.ok(pickDaily(all, '2026-12-03').filter(p => p.family).length <= 2);
});

import { genresOf, filterByGenres } from '../js/bank.js';

test('genre list and filtering for Unlimited categories', () => {
  const bank = [
    { id: 'a', genre: 'sport', genreName: 'Sport' }, { id: 'b', genre: 'sport', genreName: 'Sport' },
    { id: 'c', genre: 'food', genreName: 'Food' },
  ];
  assert.deepEqual(genresOf(bank), [{ id: 'food', name: 'Food', count: 1 }, { id: 'sport', name: 'Sport', count: 2 }]);
  assert.deepEqual(filterByGenres(bank, ['food']).map(p => p.id), ['c']);
  assert.equal(filterByGenres(bank, null).length, 3, 'no choice means every category');
  assert.equal(filterByGenres(bank, []).length, 3);
  assert.equal(filterByGenres(bank, ['gone']).length, 3, 'categories that no longer exist are ignored');
});

test('categories: every sport is one category, and sports questions in general knowledge count as sports', () => {
  for (const genre of ['nba', 'gen-nba', 'gen-nfl', 'gen-soccer', 'ufc', 'sport']) assert.equal(categoryOf({ genre, text: 'x' }), 'sports');
  assert.equal(categoryOf({ genre: 'oddballs', text: 'Name a player who has won NBA Finals MVP' }), 'sports');
  assert.equal(categoryOf({ genre: 'oddballs', text: 'Name a country that has won the Euros, the Copa America or the Gold Cup' }), 'sports');
  assert.equal(categoryOf({ genre: 'oddballs', text: 'Name a singer, rapper or band that has performed at a Super Bowl halftime show' }), 'general');
  assert.equal(categoryOf({ genre: 'twists', text: 'Name a word that rhymes with DAY' }), 'general');
  assert.equal(categoryOf({ genre: 'characters', text: 'x' }), categoryOf({ genre: 'film-tv', text: 'y' }));
});
