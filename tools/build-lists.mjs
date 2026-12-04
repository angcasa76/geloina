// Builds every hand-written genre into full answer lists.
//
// Hand-written prompts live in data/seed/<genre>.json (edit those). This script fills each
// prompt it has a data recipe for with every answer the data knows, adds new big-list
// prompts, and writes each genre as a lazily loaded genre in data/genres/. Ranking: the
// hand-picked tiers stay on top for the obvious picks, everything else follows the data's
// own measure of fame (population, chart weeks, comic appearances, ratings, word frequency...).
//
// Run from the repo root:  node tools/build-lists.mjs
// Sources download once into tools/.cache/lists (all public GitHub or npm data).
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { mergeAnswers, rankTiers, writeLazyGenre, parseCsv } from './lib/lists.mjs';
import { normalize } from '../js/normalize.js';
import { retier } from '../js/tiers.js';
import { validateBank } from '../js/bank.js';
import { createWikidata } from './lib/wikidata.mjs';

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const CACHE = `${root}/tools/.cache/lists`;
const GH = 'https://raw.githubusercontent.com/';
const TT = GH + 'rfordatascience/tidytuesday/master/data/';
const CORPORA = GH + 'dariusk/corpora/master/data/';
const NE = GH + 'nvkelso/natural-earth-vector/master/geojson/';
export const SOURCES = {
  'countries.json': GH + 'mledoze/countries/master/countries.json',
  'pokemon_species_names.csv': GH + 'PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv',
  'linguist.yml': GH + 'github-linguist/linguist/main/lib/linguist/languages.yml',
  'dogs.json': CORPORA + 'animals/dogs.json', 'cats.json': CORPORA + 'animals/cats.json', 'horses.json': CORPORA + 'animals/horses.json',
  'dinosaurs.json': CORPORA + 'animals/dinosaurs.json', 'occupations.json': CORPORA + 'humans/occupations.json',
  'genres.json': CORPORA + 'music/genres.json', 'xkcd.json': CORPORA + 'colors/xkcd.json', 'crayola.json': CORPORA + 'colors/crayola.json',
  'fruits.json': CORPORA + 'foods/fruits.json', 'vegetables.json': CORPORA + 'foods/vegetables.json', 'spices.json': CORPORA + 'foods/herbs_n_spices.json',
  'flowers.json': CORPORA + 'plants/flowers.json',
  'breed_rank.csv': TT + '2022/2022-02-01/breed_rank.csv', 'billboard.csv': TT + '2021/2021-09-14/billboard.csv',
  'audio_features.csv': TT + '2021/2021-09-14/audio_features.csv', 'bgg_details.csv': TT + '2022/2022-01-25/details.csv',
  'cocktails.csv': TT + '2020/2020-05-26/cocktails.csv', 'boston_cocktails.csv': TT + '2020/2020-05-26/boston_cocktails.csv',
  'tidy_anime.csv': TT + '2019/2019-04-23/tidy_anime.csv', 'astronauts.csv': TT + '2020/2020-07-14/astronauts.csv',
'steam.csv': TT + '2019/2019-07-30/video_games.csv',
  'marvel.csv': GH + 'fivethirtyeight/data/master/comic-characters/marvel-wikia-data.csv',
  'dc.csv': GH + 'fivethirtyeight/data/master/comic-characters/dc-wikia-data.csv',
  'bible_people.csv': GH + 'robertrouse/theographic-bible-metadata/master/CSV/People.csv',
  'airlines.dat': GH + 'jpatokal/openflights/master/data/airlines.dat', 'routes.dat': GH + 'jpatokal/openflights/master/data/routes.dat',
  'cmudict.dict': GH + 'cmusphinx/cmudict/master/cmudict.dict',
  'en_50k.txt': GH + 'hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt',
  'epa_cars.csv': TT + '2019/2019-10-15/big_epa_cars.csv',
  'ne_lakes.geojson': NE + 'ne_10m_lakes.geojson', 'ne_rivers.geojson': NE + 'ne_10m_rivers_lake_centerlines.geojson',
  'ne_regions.geojson': NE + 'ne_10m_geography_regions_polys.geojson', 'ne_peaks.geojson': NE + 'ne_10m_geography_regions_elevation_points.geojson',
};

const memo = new Map();
async function text(file) {
  if (memo.has(file)) return memo.get(file);
  const path = `${CACHE}/${file}`;
  try { await access(path); } catch {
    console.log(`  downloading ${file}...`);
    const res = await fetch(SOURCES[file]);
    if (!res.ok) throw new Error(`download failed: ${file} ${res.status}`);
    await writeFile(path, Buffer.from(await res.arrayBuffer()));
  }
  const t = await readFile(path, 'utf8');
  memo.set(file, t);
  return t;
}
const csv = async f => parseCsv((await text(f)).replace(/^﻿/, ''));
const json = async f => JSON.parse(await text(f));
const clean = s => (s || '').replace(/\s+/g, ' ').trim();
const ok = s => !!s && s.length <= 60 && !!normalize(s);
// Merge duplicate names, drop unusable aliases, then re-rank so the tiers follow the final order.
const finalize = answers => retier(mergeAnswers(answers.filter(a => ok(a.name)).map(a => ({ ...a, ...(a.aliases && { aliases: a.aliases.filter(ok) }) }))));

// ---------- combining hand-ranked answers with data ----------

const RANK = { alex: 0, meelad: 1, niall: 2, triston: 2, ryan: 3, gelo: 4 };
// entries: [{ name, aliases?, fame }] (fame: bigger is better known). Hand-picked Alex, Meelad and
// Niall answers stay on top; everything else is ordered by fame (hand-picked deep cuts the data
// does not know keep their place just ahead of the data's long tail).
export function complete(seedAnswers, entries, reject = []) {
  const rej = new Set(reject.map(normalize));
  entries = entries.filter(e => !rej.has(normalize(e.name))).map(e => (e.aliases ? { ...e, aliases: e.aliases.filter(x => !rej.has(normalize(x))) } : e));
  const fameOf = new Map();
  for (const e of entries) for (const k of [e.name, ...(e.aliases || [])].map(normalize)) if (!fameOf.has(k)) fameOf.set(k, e.fame ?? 0);
  const seedKey = new Map();
  for (const a of seedAnswers) for (const k of [a.name, ...(a.aliases || [])].map(normalize)) seedKey.set(k, a);
  const top = seedAnswers.filter(a => RANK[a.tier] <= 2 && a.tier !== 'triston').sort((a, b) => RANK[a.tier] - RANK[b.tier]);
  const tristons = seedAnswers.filter(a => a.tier === 'triston');
  const rest = seedAnswers.filter(a => RANK[a.tier] > 2);
  const restFame = a => Math.max(...[a.name, ...(a.aliases || [])].map(k => fameOf.get(normalize(k)) ?? -Infinity));
  const extra = entries.filter(e => !seedKey.has(normalize(e.name)) && !(e.aliases || []).some(x => seedKey.has(normalize(x))));
  const tail = [...rest.map(a => ({ a, f: restFame(a), seed: true })), ...extra.map(e => ({ a: e, f: e.fame ?? 0 }))]
    .sort((x, y) => (y.f === -Infinity ? 1e18 : y.f) - (x.f === -Infinity ? 1e18 : x.f));
  const ordered = [...top, ...tail.map(x => x.a)];
  const tiers = rankTiers(ordered.length);
  const ranked = ordered.map((a, i) => ({ name: a.name, tier: tiers[i], ...(a.aliases?.length && { aliases: a.aliases }) }));
  return finalize([...ranked, ...tristons]);
}

// A brand-new prompt from data only, entries already sorted by fame.
const fresh = entries => {
  const sorted = [...entries].sort((a, b) => (b.fame ?? 0) - (a.fame ?? 0));
  const t = rankTiers(sorted.length);
  return finalize(sorted.map((e, i) => ({ name: e.name, tier: t[i], ...(e.aliases?.length && { aliases: e.aliases }) })));
};

// ---------- data recipes ----------

let countriesCache;
async function countries() {
  if (countriesCache) return countriesCache;
  const all = await json('countries.json');
  const extra = new Set(['VA', 'PS', 'XK', 'TW']);
  countriesCache = all.filter(c => c.unMember || extra.has(c.cca2)).map(c => ({
    name: c.name.common, aliases: [c.name.official, ...(c.altSpellings || []).filter(s => s.length > 3)].filter(s => s !== c.name.common),
    fame: Math.log10(c.area || 1), region: c.region, subregion: c.subregion, capital: c.capital || [], cca2: c.cca2,
  }));
  return countriesCache;
}

let citiesCache;
function cities() {
  return (citiesCache ||= require('all-the-cities').filter(c => c.population > 0));
}
const cityEntries = list => list.map(c => ({ name: c.name, aliases: c.altName && c.altName !== c.name ? [c.altName] : [], fame: c.population }));

async function wordFreq() {
  const m = new Map();
  (await text('en_50k.txt')).split('\n').forEach((l, i) => { const [w] = l.split(' '); if (w) m.set(w, 50000 - i); });
  return m;
}
async function rhymes(target) {
  const dict = new Map();
  for (const l of (await text('cmudict.dict')).split('\n')) {
    const [w, ...ph] = l.replace(/#.*/, '').trim().split(' ');
    if (w && !w.includes('(')) dict.set(w, ph);
  }
  const tail = ph => { let i = ph.length - 1; while (i >= 0 && !/[12]$/.test(ph[i])) i--; return i < 0 ? null : ph.slice(i).join(' ').replace(/[12]/g, ''); };
  const want = tail(dict.get(target));
  const freq = await wordFreq();
  return [...dict].filter(([w, ph]) => w !== target && /^[a-z]+$/.test(w) && freq.has(w) && tail(ph) === want).map(([w]) => ({ name: w, fame: freq.get(w) }));
}

async function billboard() {
  const rows = await csv('billboard.csv');
  const songs = new Map();
  for (const r of rows) {
    let s = songs.get(r.song_id);
    if (!s) songs.set(r.song_id, s = { song: clean(r.song), performer: clean(r.performer), peak: 101, weeks: 0, first: 9999 });
    s.peak = Math.min(s.peak, +r.peak_position || 101);
    s.weeks = Math.max(s.weeks, +r.weeks_on_chart || 0);
    s.first = Math.min(s.first, +(r.week_id || '').split('/')[2] || 9999);
  }
  for (const s of songs.values()) s.fame = s.weeks + (101 - s.peak) * 0.6;
  return [...songs.values()];
}
const splitPerformers = p => p.split(/\s+(?:Featuring|Feat\.?|With|Duet With|&|x|X|And|,)\s+|,\s*/).map(clean).filter(ok);

async function genresBySong() {
  const m = new Map();
  for (const r of await csv('audio_features.csv')) if (r.spotify_genre && r.spotify_genre !== 'NA') m.set(r.performer, (m.get(r.performer) || '') + ' ' + r.spotify_genre.toLowerCase());
  return m;
}

async function comics(file, appearancesCol = 'APPEARANCES') {
  const rows = await csv(file);
  return rows.map(r => {
    const m = /^(.*?)\s*\((.*?)\)\s*$/.exec(clean(r.name));
    const main = m ? m[1] : clean(r.name);
    const real = m ? m[2].replace(/\s*\(.*$/, '') : '';
    return { name: main, aliases: real && real !== main ? [real] : [], fame: +r[appearancesCol] || 0 };
  }).filter(e => ok(e.name));
}

async function geo(file, featureFilter = () => true) {
  const d = await json(file);
  return d.features.map(f => f.properties).filter(featureFilter)
    .map(p => ({ name: clean(p.name_en || p.NAME_EN || p.name || p.NAME), fame: 20 - (p.scalerank ?? p.SCALERANK ?? 10) + (p.elevation ? p.elevation / 10000 : 0) }))
    .filter(e => ok(e.name));
}


// ---------- Wikidata recipes ----------
const sparql = createWikidata(`${root}/tools/.cache/wikidata`, { concurrency: 4 });
// Every item matching `where` (which binds ?x), named by its English label (or by ?c when common names
// are wanted), ranked by how many Wikipedia language editions cover it.
async function wd(where, { min = 0, common = false } = {}) {
  const nameVar = common ? '?c' : '?name';
  const rows = await sparql(`SELECT ?x ${nameVar} ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) WHERE {
    ${where}
    ?x wikibase:sitelinks ?links FILTER(?links >= ${min})
    ${common ? '' : '?x rdfs:label ?name FILTER(LANG(?name) = "en")'}
    OPTIONAL { ?x skos:altLabel ?alt FILTER(LANG(?alt) = "en") }
  } GROUP BY ?x ${nameVar} ?links`);
  const seen = new Map();
  for (const r of rows) {
    const name = clean(common ? r.c : r.name);
    if (!ok(name) || /^Q\d+$/.test(name)) continue;
    const alts = (r.alts || '').split('|').map(clean).filter(a => ok(a) && a.length >= 3 && a.length <= 40 && normalize(a) !== normalize(name)).slice(0, 3);
    const prev = seen.get(normalize(name));
    if (!prev || +r.links > prev.fame) seen.set(normalize(name), { name, aliases: alts, fame: +r.links });
  }
  return [...seen.values()];
}
const animals = cls => wd(`?x wdt:P171* wd:${cls} ; wdt:P105 wd:Q7432 ; wdt:P1843 ?c FILTER(LANG(?c) = "en")`, { common: true });

export const WIKIDATA = {
  'chr-starwars': () => wd('{ ?x wdt:P1080 wd:Q19786052 } UNION { ?x wdt:P1441 wd:Q462 } UNION { ?x wdt:P31 wd:Q33125444 }'),
  'chr-potter': () => wd('?x wdt:P1080 wd:Q5410773 .'),
  'chr-lotr': () => wd('?x wdt:P1080 wd:Q81738 .'),
  'chr-simpsons': () => wd('?x wdt:P1441 wd:Q886 .'),
  'chr-sitcom-char': () => wd('{ ?x wdt:P1441 wd:Q79784 } UNION { ?x wdt:P1441 wd:Q23831 }'),
  'film-tv-sitcom': () => wd('?x wdt:P136 wd:Q170238 ; wdt:P31 wd:Q5398426 .', { min: 3 }),
  'film-tv-drama': () => wd('?x wdt:P136 ?g ; wdt:P31 wd:Q5398426 . VALUES ?g { wd:Q1366112 wd:Q130232 wd:Q2973181 wd:Q2484376 wd:Q2297927 }', { min: 5 }),
  'film-animated-tv': () => wd('{ ?x wdt:P31 wd:Q117467246 } UNION { ?x wdt:P31 wd:Q5398426 ; wdt:P136 wd:Q581714 }', { min: 3 }),
  'film-pixar-disney': () => wd('?x wdt:P272 ?s . VALUES ?s { wd:Q127552 wd:Q191224 wd:Q1047410 } ?x wdt:P31 ?t . VALUES ?t { wd:Q29168811 wd:Q202866 }'),
  'film-director': () => wd('?x wdt:P106 wd:Q2526255 . ?x wdt:P31 wd:Q5 .', { min: 10 }),
  'art-painter': () => wd('?x wdt:P106 wd:Q1028181 . ?x wdt:P31 wd:Q5 .', { min: 10 }),
  'art-author': () => wd('?x wdt:P106 wd:Q6625963 . ?x wdt:P31 wd:Q5 .', { min: 10 }),
  'art-poet': () => wd('?x wdt:P106 wd:Q49757 . ?x wdt:P31 wd:Q5 .', { min: 15 }),
  'art-novel': () => wd('?x wdt:P7937 wd:Q8261 .', { min: 10 }),
  'art-musical': () => wd('?x wdt:P136 wd:Q2743 . FILTER NOT EXISTS { ?x wdt:P31 wd:Q11424 }'),
  'myth-greek-god': () => wd('{ ?x wdt:P31 wd:Q22989102 } UNION { ?x wdt:P31 wd:Q11688446 }'),
  'myth-norse-other': () => wd('?x wdt:P31 wd:Q178885 . FILTER NOT EXISTS { ?x wdt:P31 wd:Q22989102 } FILTER NOT EXISTS { ?x wdt:P31 wd:Q11688446 }', { min: 3 }),
  'myth-creature': () => wd('?x wdt:P31 wd:Q2239243 .'),
  'trans-car-brand': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q786820 wd:Q44294 }', { min: 3 }),
  'biz-bank': () => wd('?x wdt:P31 wd:Q22687 .', { min: 10 }),
  'biz-store': () => wd('?x wdt:P17 wd:Q16 ; wdt:P31 ?t . VALUES ?t { wd:Q507619 wd:Q18043413 }'),
  'game-card-game': () => wd('?x wdt:P31 wd:Q142714 .', { min: 1 }),
  'game-character': () => wd('?x wdt:P31 wd:Q1569167 .', { min: 1 }),
  'food-cheese': () => wd('{ ?x wdt:P31 wd:Q10943 } UNION { ?x wdt:P279 wd:Q10943 }'),
  'food-pasta': () => wd('{ ?x wdt:P31 wd:Q178 } UNION { ?x wdt:P279 wd:Q178 }'),
  'food-dessert': () => wd('{ ?x wdt:P31 wd:Q13276 } UNION { ?x wdt:P279 wd:Q13276 }'),
  'food-dish': async () => (await wd('?x wdt:P31 ?t . VALUES ?t { wd:Q746549 wd:Q2095 } ?x wdt:P495 wd:Q38 .')).map(e => ({ ...e, name: e.name.replace(/\s+PAT$/, '') })),
  'food-dish-mexican': async () => (await wd('?x wdt:P31 ?t . VALUES ?t { wd:Q746549 wd:Q2095 } ?x wdt:P495 wd:Q96 .')).map(e => ({ ...e, name: e.name.replace(/\s+PAT$/, '') })),
  'food-dish-japanese': async () => (await wd('?x wdt:P31 ?t . VALUES ?t { wd:Q746549 wd:Q2095 } ?x wdt:P495 wd:Q17 .')).map(e => ({ ...e, name: e.name.replace(/\s+PAT$/, '') })),
  'art-landmark': () => wd('?x wdt:P1435 wd:Q9259 .', { min: 3 }),
  'trans-ship': () => wd('?x wdt:P793 wd:Q906512 ; wdt:P31 ?st . ?st wdt:P279* wd:Q11446 .', { min: 2 }),
  'trans-train': () => wd('?sys wdt:P31 wd:Q5503 ; wdt:P131 ?x . ?x wdt:P31 ?ct . VALUES ?ct { wd:Q515 wd:Q1549591 wd:Q1637706 wd:Q200250 wd:Q5119 }'),
  'myth-mythical-place': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q1964689 wd:Q21193855 }', { min: 2 }),
  'mus-band': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q215380 wd:Q5741069 wd:Q2088357 }', { min: 10 }),
  'mus-singer-solo': () => wd('?x wdt:P106 wd:Q177220 ; wdt:P31 wd:Q5 .', { min: 25 }),
  'mus-instrument': () => wd('{ ?x wdt:P31 wd:Q34379 } UNION { ?x wdt:P279 wd:Q34379 }', { min: 3 }),
  'tech-app': () => wd('?x wdt:P31 wd:Q7889 ; wdt:P400 ?p . VALUES ?p { wd:Q48493 wd:Q94 }', { min: 3 }),
  'tech-social-network': () => wd('?x wdt:P31 wd:Q3220391 .', { min: 1 }),
  'hist-war': () => wd('?x wdt:P31 wd:Q198 .', { min: 10 }),
  'hist-explorer': () => wd('?x wdt:P106 wd:Q11900058 . ?x wdt:P31 wd:Q5 .', { min: 10 }),
  'space-astronomer': () => wd('?x wdt:P106 ?o . VALUES ?o { wd:Q11063 wd:Q169470 } ?x wdt:P31 wd:Q5 .', { min: 15 }),
  'nat-mammal': () => animals('Q7377'),
  'nat-reptile': () => wd('{ ?x wdt:P5473 ?id } UNION { ?x wdt:P5036 ?id } ?x wdt:P105 wd:Q7432 ; wdt:P1843 ?c FILTER(LANG(?c) = "en")', { common: true }),
  'nat-flower': async () => (await json('flowers.json')).flowers.map(name => ({ name, fame: 1 })),
  'food-fruit': async () => [...(await json('fruits.json')).fruits.map(name => ({ name, fame: 5 })), ...await wd('{ ?x wdt:P279 wd:Q1364 } UNION { ?x wdt:P31 wd:Q1364 } UNION { ?x wdt:P279 wd:Q3314483 }')],
  'food-veg': async () => [...(await json('vegetables.json')).vegetables.map(name => ({ name, fame: 5 })), ...await wd('{ ?x wdt:P279 wd:Q11004 } UNION { ?x wdt:P31 wd:Q11004 }')],
  'food-spice': async () => { const d = await json('spices.json'); return [...d.herbs, ...d.spices, ...d.mixtures].map(name => ({ name, fame: 1 })); },
  'sci-unit': () => wd('?x wdt:P31 ?t . ?t wdt:P279* wd:Q47574 .', { min: 10 }),
  'sci-math-shape': () => wd('{ ?x wdt:P31 wd:Q815741 } UNION { ?x wdt:P279 wd:Q815741 } UNION { ?x wdt:P279 wd:Q37555 } UNION { ?x wdt:P279 wd:Q15784 }'),
  'sci-scientist': () => wd('?x wdt:P106 ?o . VALUES ?o { wd:Q169470 wd:Q593644 wd:Q864503 wd:Q170790 wd:Q11063 wd:Q520549 wd:Q2374149 wd:Q350979 wd:Q82594 wd:Q901 wd:Q205375 } ?x wdt:P31 wd:Q5 .', { min: 40 }),
  'sport-athlete': () => wd('?x wdt:P27 wd:Q16 ; wdt:P31 wd:Q5 ; wdt:P106 ?o . VALUES ?o { wd:Q937857 wd:Q3665646 wd:Q19204627 wd:Q10833314 wd:Q11338576 wd:Q11513337 wd:Q10843402 wd:Q11774891 wd:Q10871364 wd:Q10841764 wd:Q11303721 wd:Q12299841 wd:Q2066131 }', { min: 12 }),
  'film-superhero': () => wd('?x wdt:P31 ?t . ?t wdt:P279* wd:Q188784 .'),
  'mus-canadian-artist': () => wd('{ ?x wdt:P27 wd:Q16 ; wdt:P106 ?o . VALUES ?o { wd:Q177220 wd:Q639669 wd:Q488205 wd:Q36834 wd:Q753110 } } UNION { ?x wdt:P31 wd:Q215380 ; wdt:P495 wd:Q16 }', { min: 5 }),
  'tech-company': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q18388277 wd:Q1058914 wd:Q210167 }', { min: 15 }),
  'space-planet-body': () => wd('?x wdt:P31/wdt:P279* wd:Q2537 .'),
  'space-mission': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q26529 wd:Q25956 wd:Q2133344 wd:Q5916 wd:Q40218 }', { min: 5 }),
  'myth-religion': () => wd('?x wdt:P31 wd:Q9174 .', { min: 5 }),
  'trans-aircraft': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q15056993 wd:Q15056995 wd:Q936518 }', { min: 5 }),
  'biz-fast-food': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q18509232 wd:Q1751429 }', { min: 1 }),
  'biz-soda': () => wd('{ ?x wdt:P279 wd:Q147538 } UNION { ?x wdt:P31 wd:Q147538 } UNION { ?x wdt:P279 wd:Q134041 } UNION { ?x wdt:P31 wd:Q134041 }'),
  'biz-cereal': () => wd('{ ?x wdt:P31 wd:Q768267 } UNION { ?x wdt:P279 wd:Q768267 }'),
  'biz-chocolate': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q1361086 wd:Q11312555 wd:Q1145313 }'),
  'biz-leader': () => wd('?co wdt:P112 ?x ; wdt:P31 ?ct . VALUES ?ct { wd:Q18388277 wd:Q1058914 wd:Q2401749 } ?x wdt:P31 wd:Q5 .', { min: 8 }),
  'ani-character': () => wd('?x wdt:P31 ?t . VALUES ?t { wd:Q80447738 wd:Q87576284 }'),
  'chr-disney': () => wd('?x wdt:P1441 ?w . ?w wdt:P272 ?s . VALUES ?s { wd:Q127552 wd:Q191224 wd:Q1047410 } ?w wdt:P31 ?ft . VALUES ?ft { wd:Q29168811 wd:Q202866 }'),
  'mod-album': () => wd('?x wdt:P31 wd:Q482994 ; wdt:P577 ?d FILTER(YEAR(?d) >= 2000)', { min: 15 }),
  'twist-flag-red': () => wd('?x wdt:P31 wd:Q3624078 ; wdt:P163 ?f . ?f wdt:P462 wd:Q3142 .'),
  'mus-song-word': async () => {
    const colour = /\b(red|blue|green|yellow|black|white|pink|purple|orange|gold|golden|silver|grey|gray|brown|violet|scarlet|crimson|indigo|amber|turquoise|lavender|ivory|cherry|rose)\b/i;
    return (await billboard()).filter(s => colour.test(s.song)).map(s => ({ name: s.song, fame: s.fame }));
  },
};

// Completes an existing hand-written prompt: id -> entries.
export const COMPLETE = {
  'geo-country-europe': async () => (await countries()).filter(c => c.region === 'Europe'),
  'geo-capital': async () => (await countries()).flatMap(c => c.capital.map(cap => ({ name: cap, fame: c.fame }))),
  'geo-canada-city': async () => cityEntries(cities().filter(c => c.country === 'CA')),
  'geo-lake': async () => geo('ne_lakes.geojson'),
  'geo-river': async () => geo('ne_rivers.geojson', p => p.featurecla === 'River'),
  'geo-mountain': async () => [...await geo('ne_peaks.geojson'), ...await geo('ne_regions.geojson', p => p.FEATURECLA === 'Range/mtn')],
  'geo-desert': async () => geo('ne_regions.geojson', p => p.FEATURECLA === 'Desert'),
  'geo-island': async () => geo('ne_regions.geojson', p => /^Island/.test(p.FEATURECLA)),
  'lang-language': async () => {
    const { iso6393 } = await import('iso-639-3');
    return iso6393.filter(l => l.scope === 'individual' || l.scope === 'macrolanguage').filter(l => l.type !== 'special')
      .map(l => ({ name: l.name.replace(/\s*\(.*\)$/, ''), fame: (l.iso6391 ? 3 : 0) + (l.type === 'living' ? 1 : 0) }));
  },
  'game-pokemon': async () => (await csv('pokemon_species_names.csv')).filter(r => r.local_language_id === '9')
    .map(r => ({ name: r.name, fame: 2000 - +r.pokemon_species_id })),
  'nat-dog-breed': async () => {
    const ranked = (await csv('breed_rank.csv')).map(r => ({ name: clean(r.Breed.replace(/\s*\(.*\)/, '')), fame: 300 - (+r['2020 Rank'] || 250) }));
    const more = (await json('dogs.json')).dogs.map(name => ({ name, fame: 0 }));
    return [...ranked, ...more];
  },
  'tech-prog-lang': async () => {
    const out = [];
    let cur = null;
    for (const line of (await text('linguist.yml')).split('\n')) {
      const m = /^([^\s#].*):$/.exec(line);
      if (m) { cur = m[1].replace(/^"|"$/g, ''); continue; }
      if (cur && /^\s+type: programming/.test(line)) out.push({ name: cur, fame: 0 });
    }
    return out;
  },
  'tech-file-extension': async () => {
    const db = require('mime-db');
    const seen = new Set();
    const out = [];
    for (const v of Object.values(db)) for (const e of v.extensions || []) if (!seen.has(e)) { seen.add(e); out.push({ name: '.' + e, aliases: [e], fame: v.source === 'iana' ? 1 : 0 }); }
    return out;
  },
  'chr-marvel': async () => comics('marvel.csv'),
  'chr-dc': async () => comics('dc.csv'),
  'game-board-game': async () => (await csv('bgg_details.csv')).map(r => ({ name: clean(r.primary), fame: +r.owned || 0 })).filter(e => ok(e.name)),
  'ani-series': async () => {
    const seen = new Map();
    for (const r of await csv('tidy_anime.csv')) {
      if (r.type !== 'TV' || seen.has(r.animeID)) continue;
      const en = clean(r.title_english);
      const name = en && en !== 'NA' ? en : clean(r.name);
      seen.set(r.animeID, { name, aliases: clean(r.name) !== name ? [clean(r.name)] : [], fame: +r.members || 0 });
    }
    return [...seen.values()].filter(e => ok(e.name));
  },
  'mod-song-2010s': async () => (await billboard()).filter(s => s.first >= 2010 && s.first <= 2019).map(s => ({ name: s.song, fame: s.fame })),
  'mod-song-2020s': async () => (await billboard()).filter(s => s.first >= 2020).map(s => ({ name: s.song, fame: s.fame })),
  'mod-rapper': async () => {
    const g = await genresBySong();
    const fame = new Map();
    for (const s of await billboard()) {
      if (s.first < 2000 || !/rap|hip hop|trap|drill/.test(g.get(s.performer) || '')) continue;
      for (const p of splitPerformers(s.performer)) fame.set(p, (fame.get(p) || 0) + s.fame);
    }
    return [...fame].map(([name, f]) => ({ name, fame: f }));
  },
  'mod-pop-star': async () => {
    const g = await genresBySong();
    const fame = new Map();
    for (const s of await billboard()) {
      if (s.first < 2000 || !/pop/.test(g.get(s.performer) || '')) continue;
      for (const p of splitPerformers(s.performer)) fame.set(p, (fame.get(p) || 0) + s.fame);
    }
    return [...fame].map(([name, f]) => ({ name, fame: f }));
  },
  'food-drink': async () => {
    const seen = new Map();
    for (const r of [...await csv('cocktails.csv'), ...await csv('boston_cocktails.csv')]) {
      const n = clean(r.drink || r.name);
      if (ok(n) && !seen.has(normalize(n))) seen.set(normalize(n), { name: n, fame: r.iba && r.iba !== 'NA' ? 2 : r.drink ? 1 : 0 });
    }
    return [...seen.values()];
  },
  'myth-bible-figure': async () => (await csv('bible_people.csv')).filter(r => r.isProperName !== 'FALSE')
    .map(r => ({ name: clean(r.name), fame: +r.verseCount || 0 })).filter(e => ok(e.name)),
  'trans-airline': async () => {
    const routes = new Map();
    for (const l of (await text('routes.dat')).split('\n')) { const id = l.split(',')[1]; if (id) routes.set(id, (routes.get(id) || 0) + 1); }
    return (await text('airlines.dat')).split('\n').map(l => l.match(/("([^"]*)"|[^,]*)(,|$)/g)?.map(x => x.replace(/,$/, '').replace(/^"|"$/g, '')))
      .filter(f => f && f[1] && f[1] !== 'Unknown' && (routes.get(f[0]) || (f[3] && f[3] !== '\\N' && f[3] !== '')))
      .map(f => ({ name: clean(f[1]), fame: (routes.get(f[0]) || 0) + (f[7] === 'Y' ? 50 : 0) })).filter(e => ok(e.name));
  },
  'space-astronaut': async () => {
    const m = new Map();
    for (const r of await csv('astronauts.csv')) {
      const [last, first] = r.name.split(',').map(clean);
      const name = first ? `${first} ${last}` : last;
      m.set(name, { name, fame: (+r.total_hrs_sum || 0) / 100 + (+r.total_number_of_missions || 0) });
    }
    return [...m.values()];
  },
  'sci-dinosaur': async () => (await json('dinosaurs.json')).dinosaurs.map(name => ({ name, fame: 0 })),
  'mus-genre': async () => (await json('genres.json')).genres.map(name => ({ name, fame: 0 })),
  'game-video-game': () => wd('?x wdt:P31 wd:Q7889 ; wdt:P123 wd:Q8093 .', { min: 2 }),
  'lang-rhyme-cat': () => rhymes('cat'),
  'twist-rhyme-day': () => rhymes('day'),
  'lang-palindrome': async () => [...await wordFreq()].filter(([w]) => w.length >= 3 && /^[a-z]+$/.test(w) && w === [...w].reverse().join('')).map(([w, f]) => ({ name: w, fame: f })),
  'lang-long-word': async () => {
    const dict = new Set((await text('cmudict.dict')).split('\n').map(l => l.split(' ')[0]));
    return [...await wordFreq()].filter(([w]) => w.length >= 12 && /^[a-z]+$/.test(w) && dict.has(w)).map(([w, f]) => ({ name: w, fame: f }));
  },
};

const CA_PROVINCES = { '08': 'Ontario', 10: 'Quebec', '02': 'British Columbia', '01': 'Alberta', 11: 'Saskatchewan', '03': 'Manitoba', '07': 'Nova Scotia', '04': 'New Brunswick' };
const CITY_COUNTRIES = { GB: 'the United Kingdom', FR: 'France', DE: 'Germany', IT: 'Italy', ES: 'Spain', PT: 'Portugal', NL: 'the Netherlands', BE: 'Belgium',
  CH: 'Switzerland', AT: 'Austria', IE: 'Ireland', SE: 'Sweden', NO: 'Norway', PL: 'Poland', GR: 'Greece', TR: 'Turkey', RU: 'Russia', UA: 'Ukraine',
  JP: 'Japan', CN: 'China', KR: 'South Korea', IN: 'India', PK: 'Pakistan', PH: 'the Philippines', VN: 'Vietnam', TH: 'Thailand', ID: 'Indonesia',
  AU: 'Australia', NZ: 'New Zealand', BR: 'Brazil', AR: 'Argentina', CO: 'Colombia', CL: 'Chile', PE: 'Peru', MX: 'Mexico', NG: 'Nigeria', EG: 'Egypt',
  ZA: 'South Africa', MA: 'Morocco', KE: 'Kenya', IR: 'Iran', SA: 'Saudi Arabia', IL: 'Israel', LB: 'Lebanon', JM: 'Jamaica', CU: 'Cuba' };

// Brand-new prompts per genre.
export const ADD = {
  geography: async () => {
    const cs = await countries();
    const out = [
      { id: 'geo-country', text: 'Name a country', when: 'current', broad: true, answers: fresh(cs) },
      { id: 'geo-us-city', text: 'Name a city or town in the United States', when: 'current', answers: fresh(cityEntries(cities().filter(c => c.country === 'US'))) },
      { id: 'geo-big-city', text: 'Name a city with more than 100,000 people', when: 'current', broad: true, answers: fresh(cityEntries(cities().filter(c => c.population >= 100000))) },
      { id: 'geo-million-city', text: 'Name a city with more than a million people', when: 'current', answers: fresh(cityEntries(cities().filter(c => c.population >= 1000000))) },
    ];
    for (const [region, label] of [['Africa', 'Africa'], ['Asia', 'Asia'], ['Americas', 'North or South America'], ['Oceania', 'Oceania']]) {
      out.push({ id: `geo-country-${normalize(region)}`, text: `Name a country in ${label}`, when: 'current', answers: fresh(cs.filter(c => c.region === region)) });
    }
    for (const [code, prov] of Object.entries(CA_PROVINCES)) {
      out.push({ id: `geo-city-${normalize(prov).replace(/ /g, '-')}`, text: `Name a city or town in ${prov}`, when: 'current', broad: false,
        answers: fresh(cityEntries(cities().filter(c => c.country === 'CA' && c.adminCode === code.padStart(2, '0')))) });
    }
    for (const [code, name] of Object.entries(CITY_COUNTRIES)) {
      out.push({ id: `geo-city-${code.toLowerCase()}`, text: `Name a city in ${name}`, when: 'current', broad: false,
        answers: fresh(cityEntries(cities().filter(c => c.country === code && c.population >= 5000))) });
    }
    return out;
  },
  everyday: async () => {
    const skip = /fund|unit|unidad|wir|mvdol|sdr|sucre|bond|testing|gold|silver|platinum|palladium|no currency|codes/i;
    const cur = require('currency-codes').data.filter(c => !skip.test(c.currency) && (!c.code.startsWith('X') || ['XAF', 'XOF', 'XCD', 'XPF'].includes(c.code)));
    const big = ['USD', 'EUR', 'JPY', 'GBP', 'CNY', 'CAD', 'AUD', 'CHF', 'INR', 'MXN', 'RUB', 'KRW', 'BRL'];
    return [{ id: 'day-currency', text: 'Name a currency (like the euro)', when: 'current',
      answers: fresh(cur.map(c => ({ name: c.currency, aliases: [c.code], fame: big.includes(c.code) ? 100 - big.indexOf(c.code) : c.countries.length }))) }];
  },
  transport: async () => {
    const STRIP = /\b(2WD|4WD|AWD|FWD|RWD|4x4|FFV|CNG|Hybrid|Plug-in|PHEV|EV|Pickup|Cab Chassis|Van|Wagon|Convertible|Coupe|Sedan|Hatchback|Turbo|Diesel|Limited|LWB|SWB|quattro|xDrive|sDrive|4Matic|4motion|Sportwagen|[0-9]\.[0-9]L?)\b/gi;
    const models = new Map();
    for (const r of await csv('epa_cars.csv')) {
      const core = clean(r.model.replace(STRIP, ' ').replace(/[\/(].*$/, ''));
      if (!ok(core) || core.length < 2) continue;
      const k = normalize(core);
      const m = models.get(k) || { name: core, aliases: new Set(), years: new Set() };
      m.aliases.add(`${r.make} ${core}`);
      m.years.add(r.year);
      models.set(k, m);
    }
    return [{ id: 'trans-car-model', text: 'Name a car model (like the Civic)', when: 'since 1984', broad: true,
      answers: fresh([...models.values()].map(m => ({ name: m.name, aliases: [...m.aliases].slice(0, 3), fame: m.years.size }))) }];
  },
  twists: async () => [{ id: 'twist-crayola', text: 'Name a Crayola crayon colour', when: 'all-time',
    answers: fresh((await json('crayola.json')).colors.map(c => ({ name: c.color, fame: 0 }))) }],
  nature: async () => [
    { id: 'nat-cat-breed', text: 'Name a cat breed', when: 'timeless', answers: fresh((await json('cats.json')).cats.map(name => ({ name }))) },
    { id: 'nat-horse-breed', text: 'Name a horse breed', when: 'timeless', answers: fresh((await json('horses.json')).horses.map(name => ({ name }))) },
  ],
  'music-modern': async () => {
    const fame = new Map();
    for (const s of await billboard()) if (s.first >= 2000) for (const p of splitPerformers(s.performer)) fame.set(p, (fame.get(p) || 0) + s.fame);
    return [{ id: 'mod-hot100-artist', text: 'Name a musician with a Billboard Hot 100 hit', when: 'since 2000', broad: true, answers: fresh([...fame].map(([name, f]) => ({ name, fame: f }))) }];
  },
  music: async () => {
    const songs = await billboard();
    return [{ id: 'mus-hot100-song', text: 'Name a song that made the Billboard Hot 100', when: 'all-time', answers: fresh(songs.map(s => ({ name: s.song, fame: s.fame }))) }];
  },
};


// ---------- everyday-style prompts built from data ----------
const ARTISTS = ['Michael Jackson', 'Taylor Swift', 'Drake', 'The Beatles', 'Eminem', 'Beyoncé', 'Rihanna', 'Kanye West', 'The Weeknd', 'Ed Sheeran',
  'Queen', 'Elvis Presley', 'Madonna', 'Justin Bieber', 'Kendrick Lamar', 'Bruno Mars', 'Coldplay', 'Lady Gaga', 'Ariana Grande', 'Billie Eilish', 'Bad Bunny', 'Travis Scott'];
async function artistSongs(artist) {
  const rows = await wd(`?a rdfs:label "${artist}"@en ; wikibase:sitelinks ?al FILTER(?al > 40) ?x wdt:P175 ?a ; wdt:P31 ?t . VALUES ?t { wd:Q7366 wd:Q134556 wd:Q1196988 }`);
  // chart songs where the artist is one of the credited performers (not just a name that contains it)
  const chart = (await billboard()).filter(x => splitPerformers(x.performer).some(p => normalize(p) === normalize(artist))).map(x => ({ name: x.song, fame: 1000 + x.fame }));
  return [...chart, ...rows];
}
const ONE_VOWEL = n => new Set(n.toLowerCase().replace(/[^aeiou]/g, '')).size === 1;
const COUNTRY_BRANDS = { Q17: 'Japan', Q884: 'South Korea', Q183: 'Germany', Q38: 'Italy', Q34: 'Sweden', Q142: 'France', Q16: 'Canada', Q145: 'the United Kingdom', Q148: 'China' };
const EU = ['Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Czechia', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Ireland', 'Italy',
  'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Netherlands', 'Poland', 'Portugal', 'Romania', 'Slovakia', 'Slovenia', 'Spain', 'Sweden'];
const COFFEE = ['Starbucks', 'Tim Hortons', "Dunkin'", 'Costa Coffee', 'Second Cup', 'McCafé', "Peet's Coffee", 'The Coffee Bean & Tea Leaf', 'Caribou Coffee', 'Dutch Bros',
  'Pret A Manger', 'Caffè Nero', 'Blue Bottle Coffee', 'Luckin Coffee', "Gloria Jean's", 'Biggby Coffee', "Scooter's Coffee", 'Country Style', 'Coffee Time', "Balzac's Coffee",
  'Café Coffee Day', 'Juan Valdez Café', "Tully's Coffee", 'Doutor', 'Komeda Coffee', 'Ediya Coffee', 'Mega Coffee', 'Black Rifle Coffee', 'Philz Coffee', 'Intelligentsia',
  'Stumptown', 'La Colombe', 'Barista', 'Highlands Coffee', 'Trung Nguyên', 'Coffee Republic', 'Esquires', 'Gregorys Coffee', 'Krispy Kreme', 'Tim Horton', 'Cafe Depot',
  'Pilot Coffee', 'Balzac', 'Coffee Culture', 'Aroma Espresso Bar', 'Paris Baguette', 'Tom N Toms', 'Hollys Coffee', 'A Twosome Place', 'Caffè Bene', 'Joe & the Juice',
  'Espresso House', 'Wayne\'s Coffee', 'Robert\'s Coffee', 'Coffee Fellows', 'Tchibo', 'Segafredo', 'Lavazza', 'Illy', 'Gong cha', 'Kaldi Coffee', 'Starbucks Reserve'];

export const ADD_MORE = {
  geography: async () => {
    const all = await json('countries.json');
    const un = all.filter(c => c.unMember || ['VA', 'PS', 'XK', 'TW'].includes(c.cca2));
    const fame = c => Math.log10(c.area || 1);
    const out = [];
    const mk = (id, text, list) => out.push({ id, text, when: 'current', answers: fresh(list) });
    mk('geo-nationality-ian', 'Name a present-day nationality that ends in -ian (like Canadian)',
      un.map(c => c.demonyms?.eng?.m).filter(d => d && /ian$/i.test(d)).map(d => ({ name: d, fame: 0 })));
    for (const [code, lang] of [['eng', 'English'], ['fra', 'French'], ['spa', 'Spanish'], ['ara', 'Arabic']]) {
      mk(`geo-official-${lang.toLowerCase()}`, `Name a country where ${lang} is an official language`,
        un.filter(c => c.languages && c.languages[code]).map(c => ({ name: c.name.common, aliases: [c.name.official], fame: fame(c) })));
    }
    mk('geo-landlocked', 'Name a landlocked country (no coastline)', un.filter(c => c.landlocked).map(c => ({ name: c.name.common, fame: fame(c) })));
    mk('geo-one-vowel', 'Name a country whose name uses only one vowel letter (like Chad or Japan)', un.filter(c => ONE_VOWEL(c.name.common)).map(c => ({ name: c.name.common, fame: fame(c) })));
    mk('geo-eu', 'Name a country in the European Union', EU.map((name, i) => ({ name, aliases: name === 'Czechia' ? ['Czech Republic'] : [], fame: 0 })));
    const monarchies = await wd('?x wdt:P31 wd:Q3624078 ; wdt:P122 ?g . ?g wdt:P279* wd:Q7269 .');
    mk('geo-monarchy', 'Name a country with a monarch (a king, queen, emperor, sultan...)', monarchies);
    const prefix = /^(Los|Las|La|Le|Les|El|Al|San|Santa|Santo|São|Saint|St\.?|Sainte|Port|Fort)\s/;
    mk('geo-city-prefix', 'Name a city whose name starts with Los, Las, La, Le, El, San, Santa, Saint, Port or Fort',
      cityEntries(cities().filter(c => c.population >= 20000 && prefix.test(c.name))));
    return out;
  },
  language: async () => {
    const { iso6393 } = await import('iso-639-3');
    const names = iso6393.filter(l => (l.scope === 'individual' || l.scope === 'macrolanguage') && l.type !== 'special').map(l => l.name.replace(/\s*\(.*\)$/, ''));
    return [{ id: 'lang-ends-an', text: 'Name a real-life language that ends in -an (like Italian)', when: 'all-time',
      answers: fresh(names.filter(n => /an$/i.test(n) && !/\s/.test(n)).map(name => ({ name, fame: /^(English|Spanish|German|Italian|Russian|Persian|Korean|Indonesian|Hungarian|Albanian|Armenian|Norwegian|Ukrainian|Romanian|Croatian|Serbian|Bulgarian|Malaysian|Tagalog|Catalan|Latvian|Lithuanian|Estonian|Belarusian|Slovenian|Macedonian|Georgian|Hawaiian|Haitian|Mongolian|Tibetan|Samoan|Tongan|Fijian)$/.test(name) ? 10 : 0 }))) }];
  },
  music: async () => {
    const out = [];
    for (const a of ARTISTS) {
      const answers = fresh(await artistSongs(a));
      if (answers.length >= 20) out.push({ id: `mus-songs-${normalize(a).replace(/ /g, '-')}`, text: a === 'The Beatles' ? 'Name a Beatles song' : a.startsWith('The ') ? `Name a song by ${a}` : `Name a ${a} song`, when: 'all-time', answers });
    }
    return out;
  },
  characters: async () => [{ id: 'chr-seinfeld', text: 'Name a Seinfeld character', when: 'all-time', answers: fresh(await wd('?x wdt:P1441 wd:Q23733 .')) }],
  nature: async () => {
    // one-word animals, from every animal list we have
    const pool = new Map();
    for (const cls of ['Q7377', 'Q5113', 'Q1390', 'Q10811', 'Q10908']) {
      for (const e of await (cls === 'Q5113' ? wd('?x wdt:P2026 ?id ; wdt:P105 wd:Q7432 ; wdt:P1843 ?c FILTER(LANG(?c) = "en")', { common: true }) : animals(cls)).catch(() => [])) {
        if (/^[A-Za-z]+$/.test(e.name)) { const k = e.name.toLowerCase(); if (!pool.has(k) || pool.get(k).fame < e.fame) pool.set(k, { name: e.name[0].toUpperCase() + e.name.slice(1).toLowerCase(), fame: e.fame }); }
      }
    }
    for (const name of (await json('dinosaurs.json')).dinosaurs) if (/^[A-Za-z]+$/.test(name) && !pool.has(name.toLowerCase())) pool.set(name.toLowerCase(), { name, fame: 0 });
    return [{ id: 'nat-one-word-animal', text: 'Name a one-word animal (like tiger)', when: 'timeless', broad: true, answers: fresh([...pool.values()]) }];
  },
  'business-brands': async () => {
    const out = [{ id: 'biz-coffee-chain', text: 'Name a coffee shop chain', when: 'all-time', answers: fresh(COFFEE.map((name, i) => ({ name, fame: 100 - i }))) }];
    for (const [q, place] of Object.entries(COUNTRY_BRANDS)) {
      const list = await wd(`?x wdt:P17 wd:${q} ; wdt:P31 ?t . VALUES ?t { wd:Q4830453 wd:Q431289 wd:Q891723 wd:Q6881511 wd:Q167037 }`, { min: 25 });
      out.push({ id: `biz-brand-${q.toLowerCase()}`, text: `Name an international brand based in ${place}`, when: 'current', answers: fresh(list) });
    }
    return out;
  },
};

// ---------- build ----------

if (import.meta.url === `file://${process.argv[1]}`) {
  await mkdir(CACHE, { recursive: true });
  const genres = JSON.parse(await readFile(`${root}/data/seed/genres.json`, 'utf8'));
  let total = 0, grown = 0;
  for (const g of genres) {
    const seed = JSON.parse(await readFile(`${root}/data/seed/${g.id}.json`, 'utf8'));
    const prompts = [];
    for (const p of seed) {
      const recipe = COMPLETE[p.id] || WIKIDATA[p.id];
      let entries = null;
      if (recipe) try { entries = await recipe(); } catch (e) { console.log(`  ! ${p.id}: ${e.message.slice(0, 100)} (kept the hand-written list)`); }
      if (entries) {
        const before = p.answers.length;
        const answers = complete(p.answers, entries, p.reject);
        console.log(`  ${p.id}: ${before} -> ${answers.length}`);
        grown++;
        prompts.push({ ...p, answers });
      } else prompts.push({ ...p, answers: complete(p.answers, []) });
    }
    const extra = [...(ADD[g.id] ? await ADD[g.id]() : []), ...(ADD_MORE[g.id] ? await ADD_MORE[g.id]().catch(e => { console.log(`  ! ${g.id} extras: ${e.message.slice(0, 100)}`); return []; }) : [])];
    for (const p of extra) {
      if (p.answers.length < 20) { console.log(`  skip ${p.id}: ${p.answers.length} answers`); continue; }
      console.log(`  + ${p.id}: ${p.answers.length}`);
      prompts.push(p);
    }
    const errs = validateBank(prompts);
    if (errs.length) { console.log(errs.slice(0, 20).join('\n')); throw new Error(`${g.id}: ${errs.length} problems`); }
    await writeLazyGenre(root, { id: g.id, name: g.name, prompts });
    total += prompts.length;
    console.log(`${g.name}: ${prompts.length} prompts, ${prompts.reduce((n, p) => n + p.answers.length, 0)} answers`);
  }
  console.log(`done: ${total} prompts, ${grown} completed from data`);
}
