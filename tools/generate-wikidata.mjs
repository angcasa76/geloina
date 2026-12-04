// Generates big batches of prompts from Wikidata (free, public data), with rarity
// tiers set from how famous each answer is (number of Wikipedia language editions).
//
// Run on your own computer (needs internet and Node 18+):
//   node tools/generate-wikidata.mjs --list
//   node tools/generate-wikidata.mjs --template soccer-rosters --dry-run
//   node tools/generate-wikidata.mjs --template soccer-rosters
//   node tools/generate-wikidata.mjs --all
// NBA and NFL come from tools/build-nba.mjs and tools/build-nfl.mjs instead (full league data).
// Each template writes data/genres/gen-<template>/ (chunks) + a manifest, and adds it to data/index.json.
// Then run: node tools/validate-bank.mjs
import { writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import { variantKeys } from '../js/bank.js';
import { rankTiers, mergeAnswers } from './lib/lists.mjs';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'GeloinaPromptGenerator/1.0 (fan trivia game; contact via GitHub)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function sparql(query, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(ENDPOINT + '?format=json&query=' + encodeURIComponent(query), {
      headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' },
    });
    if (res.ok) {
      const json = await res.json();
      await sleep(1100); // be polite to the public endpoint
      return json.results.bindings;
    }
    if (res.status === 429 || res.status >= 500) { await sleep(5000 * (i + 1)); continue; }
    throw new Error(`Wikidata ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  throw new Error('Wikidata kept failing; try again later');
}

const v = (b, k) => b[k]?.value;
const qid = uri => uri.split('/').pop();

// Answers sorted most-famous first; tiers follow a fame curve (rankTiers).
export function tierAnswers(rows, { max = Infinity } = {}) {
  const seen = new Set();
  const list = [];
  for (const r of rows) {
    const name = (r.name || '').trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key) || /^Q\d+$/.test(name)) continue;
    seen.add(key);
    const aliases = [...new Set((r.aliases || []).map(a => a.trim()).filter(a => a && a.toLowerCase() !== key && a.length <= 40))].slice(0, 4);
    list.push({ name, aliases, links: r.links });
    if (list.length >= max) break;
  }
  list.sort((a, b) => b.links - a.links);
  // A few famous answers soak up most guesses; the long tail is deep cuts (see rankTiers).
  const tiers = rankTiers(list.length);
  return mergeAnswers(list.map((a, i) => (a.aliases.length ? { name: a.name, tier: tiers[i], aliases: a.aliases } : { name: a.name, tier: tiers[i] })));
}

const memberQuery = (filter, limit = 20000) => `
SELECT ?x ?name ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) WHERE {
  ${filter}
  ?x wikibase:sitelinks ?links .
  ?x rdfs:label ?name . FILTER(LANG(?name) = "en")
  OPTIONAL { ?x skos:altLabel ?alt . FILTER(LANG(?alt) = "en") }
} GROUP BY ?x ?name ?links ORDER BY DESC(?links) LIMIT ${limit}`;

const rowsOf = bindings => bindings.map(b => ({ name: v(b, 'name'), links: +v(b, 'links'), aliases: (v(b, 'alts') || '').split('|') }));

// Seeds: things each prompt is about (a team, an artist, a country).
const seedQuery = (filter, limit) => `
SELECT ?s ?name ?links WHERE {
  ${filter}
  ?s wikibase:sitelinks ?links .
  ?s rdfs:label ?name . FILTER(LANG(?name) = "en")
} ORDER BY DESC(?links) LIMIT ${limit}`;

// Top 20+ soccer leagues, by their English Wikidata label and country.
export const SOCCER_LEAGUES = [
  ['Premier League', 'United Kingdom'], ['EFL Championship', 'United Kingdom'], ['La Liga', 'Spain'],
  ['Serie A', 'Italy'], ['Bundesliga', 'Germany'], ['Ligue 1', 'France'], ['Eredivisie', 'Kingdom of the Netherlands'],
  ['Primeira Liga', 'Portugal'], ['Belgian Pro League', 'Belgium'], ['Süper Lig', 'Turkey'],
  ['Major League Soccer', 'United States of America'], ['Campeonato Brasileiro Série A', 'Brazil'], ['Saudi Pro League', 'Saudi Arabia'],
];
const leagueMatch = ([label, country]) => `?league rdfs:label ${JSON.stringify(label)}@en ; wdt:P17 ?lc . ?lc rdfs:label ${JSON.stringify(country)}@en .`;

let leagueCache = null;
async function leagues() {
  if (leagueCache) return leagueCache;
  leagueCache = [];
  for (const lg of SOCCER_LEAGUES) {
    const rows = await sparql(`SELECT DISTINCT ?league WHERE { ${leagueMatch(lg)} } LIMIT 1`);
    if (rows.length) leagueCache.push({ id: qid(v(rows[0], 'league')), name: lg[0] });
    else console.log(`  (league not found: ${lg[0]})`);
  }
  return leagueCache;
}
const TOP5 = ['Premier League', 'La Liga', 'Serie A', 'Bundesliga', 'Ligue 1'];
const NATIONS = [['Brazil', 'Brazilian'], ['Argentina', 'Argentine'], ['France', 'French'], ['Spain', 'Spanish'], ['Germany', 'German'],
  ['Portugal', 'Portuguese'], ['Kingdom of the Netherlands', 'Dutch'], ['United Kingdom', 'British'], ['Italy', 'Italian'], ['Belgium', 'Belgian'],
  ['United States of America', 'American'], ['Canada', 'Canadian'], ['Nigeria', 'Nigerian'], ['Senegal', 'Senegalese'], ['Ivory Coast', 'Ivorian'],
  ['Japan', 'Japanese'], ['South Korea', 'South Korean'], ['Mexico', 'Mexican'], ['Uruguay', 'Uruguayan'], ['Colombia', 'Colombian'],
  ['Croatia', 'Croatian'], ['Serbia', 'Serbian'], ['Morocco', 'Moroccan'], ['Ghana', 'Ghanaian'], ['Denmark', 'Danish'], ['Sweden', 'Swedish']];
const countryMatch = (varName, label) => `${varName} rdfs:label ${JSON.stringify(label)}@en ; wdt:P31 ?ctype . VALUES ?ctype { wd:Q6256 wd:Q3624078 }`;
const TROPHIES = ['UEFA Champions League', 'UEFA Europa League', 'FA Cup', 'EFL Cup', 'Copa del Rey', 'Coppa Italia', 'DFB-Pokal', 'Coupe de France', 'Copa Libertadores', 'Taça de Portugal', 'KNVB Cup'];
const COLOURS = ['red', 'blue', 'white', 'black', 'yellow', 'green', 'orange', 'claret', 'sky blue', 'purple'];
const GAME_SERIES = ['Super Mario', 'The Legend of Zelda', 'Pokémon', 'Final Fantasy', 'Call of Duty', "Assassin's Creed", 'Sonic the Hedgehog', 'Mega Man', 'Kirby', 'Resident Evil', 'Need for Speed', 'FIFA', 'Madden NFL', 'NBA 2K', 'Street Fighter', 'Mortal Kombat', 'Tekken', 'Metal Gear', 'Castlevania', 'Donkey Kong', 'Star Wars', 'Batman: Arkham', 'Halo', 'Grand Theft Auto', 'The Sims', 'Tomb Raider', 'Crash Bandicoot', 'Spyro', 'Fire Emblem', 'Dragon Quest'];
const CUISINES = [['Italy', 'Italian'], ['Mexico', 'Mexican'], ['Japan', 'Japanese'], ['India', 'Indian'], ['People\'s Republic of China', 'Chinese'],
  ['France', 'French'], ['Spain', 'Spanish'], ['Greece', 'Greek'], ['South Korea', 'Korean'], ['Thailand', 'Thai'], ['Turkey', 'Turkish'],
  ['Lebanon', 'Lebanese'], ['Brazil', 'Brazilian'], ['Canada', 'Canadian'], ['United States of America', 'American'], ['United Kingdom', 'British'],
  ['Germany', 'German'], ['Vietnam', 'Vietnamese'], ['Philippines', 'Filipino'], ['Peru', 'Peruvian'], ['Morocco', 'Moroccan'], ['Indonesia', 'Indonesian']];
const TAXA = [['Selachimorpha', 'shark'], ['Strigiformes', 'owl'], ['Psittaciformes', 'parrot'], ['Spheniscidae', 'penguin'], ['Cetacea', 'whale or dolphin'],
  ['Felidae', 'wild cat'], ['Testudines', 'turtle or tortoise'], ['Canidae', 'wild dog, wolf or fox'], ['Cervidae', 'deer'], ['Accipitridae', 'eagle or hawk'],
  ['Crocodylia', 'crocodile or alligator'], ['Primates', 'monkey or ape'], ['Bovidae', 'antelope, goat or cattle relative'], ['Anatidae', 'duck, goose or swan']];

export const TEMPLATES = {
  'soccer-league-clubs': {
    genre: 'Soccer Leagues',
    when: 'all-time',
    seedList: () => leagues(),
    prompt: league => `Name a club that has played in the ${league}`,
    members: s => memberQuery(`?x wdt:P118 wd:${s} ; wdt:P31 wd:Q476028 .`),
  },
  'soccer-rosters': {
    genre: 'Soccer Club Rosters',
    when: 'all-time',
    // every club that has played in any of the leagues above
    seedList: async () => {
      const out = new Map();
      for (const lg of SOCCER_LEAGUES) {
        const rows = await sparql(`SELECT DISTINCT ?s ?name WHERE {
          ${leagueMatch(lg)}
          ?s wdt:P118 ?league ; wdt:P31 wd:Q476028 ; wikibase:sitelinks ?links .
          ?s rdfs:label ?name . FILTER(LANG(?name) = "en") FILTER(?links >= 15)
        }`);
        for (const r of rows) out.set(qid(v(r, 's')), v(r, 'name'));
        console.log(`  ${lg[0]}: ${rows.length} clubs`);
      }
      return [...out].map(([id, name]) => ({ id, name }));
    },
    prompt: club => `Name a player who has played for ${club}`,
    members: s => memberQuery(`?x wdt:P54 wd:${s} ; wdt:P106 wd:Q937857 .`),
  },
  'soccer-nationality': {
    genre: 'Soccer Nationalities',
    when: 'all-time',
    items: async () => (await leagues()).filter(l => TOP5.includes(l.name) || ['Major League Soccer', 'Saudi Pro League'].includes(l.name))
      .flatMap(l => NATIONS.map(([country, demonym]) => ({
        key: `${l.id}-${demonym}`.toLowerCase(),
        text: `Name a ${demonym} player who has played in the ${l.name}`,
        query: memberQuery(`${countryMatch('?c', country)} ?x wdt:P27 ?c ; wdt:P106 wd:Q937857 ; wdt:P54 ?club . ?club wdt:P118 wd:${l.id} .`),
      }))),
  },
  'soccer-pairs': {
    genre: 'Soccer Two Clubs',
    when: 'all-time',
    items: async () => {
      const ids = (await leagues()).filter(l => TOP5.includes(l.name)).map(l => 'wd:' + l.id).join(' ');
      const clubs = (await sparql(`SELECT DISTINCT ?s ?name ?links WHERE { VALUES ?lg { ${ids} } ?s wdt:P118 ?lg ; wdt:P31 wd:Q476028 ; wikibase:sitelinks ?links . ?s rdfs:label ?name . FILTER(LANG(?name)="en") } ORDER BY DESC(?links) LIMIT 26`))
        .map(b => ({ id: qid(v(b, 's')), name: v(b, 'name') }));
      const out = [];
      for (let i = 0; i < clubs.length; i++) for (let j = i + 1; j < clubs.length; j++) {
        const [a, b] = [clubs[i], clubs[j]];
        out.push({ key: `${a.id}-${b.id}`.toLowerCase(), text: `Name a player who has played for both ${a.name} and ${b.name}`,
          query: memberQuery(`?x wdt:P54 wd:${a.id} ; wdt:P54 wd:${b.id} ; wdt:P106 wd:Q937857 .`) });
      }
      return out;
    },
  },
  'soccer-trophies': {
    genre: 'Soccer Trophies',
    when: 'all-time',
    items: async () => TROPHIES.map(t => ({
      key: t.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      text: `Name a club that has won the ${t}`,
      query: memberQuery(`?comp rdfs:label ${JSON.stringify(t)}@en . { ?season wdt:P3450 ?comp ; wdt:P1346 ?x . } UNION { ?comp wdt:P1346 ?x . } ?x wdt:P31 wd:Q476028 .`),
    })),
  },
  'soccer-colours': {
    genre: 'Soccer Club Colours',
    when: 'current',
    items: async () => {
      const ids = (await leagues()).map(l => 'wd:' + l.id).join(' ');
      return COLOURS.map(c => ({ key: c.replace(/ /g, '-'), text: `Name a soccer club whose colours include ${c}`,
        query: memberQuery(`VALUES ?lg { ${ids} } ?x wdt:P118 ?lg ; wdt:P31 wd:Q476028 ; wdt:P6364 ?col . ?col rdfs:label ${JSON.stringify(c)}@en .`) }));
    },
  },
  'soccer-stadiums': {
    genre: 'Stadiums',
    when: 'current',
    items: async () => [['United Kingdom', 'the UK'], ['Spain', 'Spain'], ['Italy', 'Italy'], ['Germany', 'Germany'], ['France', 'France'], ['Brazil', 'Brazil'],
      ['United States of America', 'the United States'], ['Portugal', 'Portugal'], ['Kingdom of the Netherlands', 'the Netherlands'], ['Turkey', 'Turkey']]
      .map(([country, nice]) => ({ key: nice.toLowerCase().replace(/[^a-z]+/g, '-'), text: `Name a stadium in ${nice}`,
        query: memberQuery(`${countryMatch('?c', country)} ?x wdt:P17 ?c ; wdt:P31 ?st . VALUES ?st { wd:Q483110 wd:Q1076486 }`) })),
  },
  'pro-nationality': {
    genre: 'NBA and NFL Nationalities',
    when: 'all-time',
    items: async () => [['Canada', 'Canadian'], ['France', 'French'], ['Serbia', 'Serbian'], ['Australia', 'Australian'], ['Germany', 'German'],
      ['Spain', 'Spanish'], ['Nigeria', 'Nigerian'], ['Lithuania', 'Lithuanian'], ['Croatia', 'Croatian'], ['Greece', 'Greek'], ['Turkey', 'Turkish'],
      ['Argentina', 'Argentine'], ['Brazil', 'Brazilian'], ['Cameroon', 'Cameroonian'], ['Latvia', 'Latvian'], ['Slovenia', 'Slovenian']]
      .map(([country, demonym]) => ({ key: `nba-${demonym}`.toLowerCase(), text: `Name a ${demonym} player who has played in the NBA`,
        query: memberQuery(`${countryMatch('?c', country)} ?x wdt:P27 ?c ; wdt:P106 wd:Q3665646 ; wdt:P54 ?t . ?t wdt:P118 wd:Q155223 .`) })),
  },
  'game-series': {
    genre: 'Video Game Series',
    when: 'all-time',
    items: async () => GAME_SERIES.map(series => ({ key: series.toLowerCase().replace(/[^a-z0-9]+/g, '-'), text: `Name a ${series} video game`,
      query: memberQuery(`?ser rdfs:label ${JSON.stringify(series)}@en . ?x wdt:P179 ?ser ; wdt:P31 wd:Q7889 .`) })),
  },
  'cuisine-dishes': {
    genre: 'Food by Country',
    when: 'timeless',
    items: async () => CUISINES.map(([country, adj]) => ({ key: adj.toLowerCase(), text: `Name a ${adj} dish or food`,
      query: memberQuery(`${countryMatch('?c', country)} ?x wdt:P495 ?c ; wdt:P31/wdt:P279* ?f . VALUES ?f { wd:Q746549 }`) })),
  },
  'animal-groups': {
    genre: 'Animals by Group',
    when: 'timeless',
    items: async () => TAXA.map(([taxon, nice]) => ({ key: nice.toLowerCase().replace(/[^a-z]+/g, '-'), text: `Name a kind of ${nice}`,
      // species with an English common name, under this group
      query: `SELECT ?x ?name ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) WHERE {
        ?t rdfs:label ${JSON.stringify(taxon)}@en . ?x wdt:P171+ ?t ; wdt:P105 wd:Q7432 ; wdt:P1843 ?name . FILTER(LANG(?name) = "en")
        ?x wikibase:sitelinks ?links . OPTIONAL { ?x wdt:P1843 ?alt . FILTER(LANG(?alt) = "en") }
      } GROUP BY ?x ?name ?links ORDER BY DESC(?links) LIMIT 20000` })),
  },
  'artist-songs': {
    genre: 'Songs by Artist',
    when: 'all-time',
    // musical artists with a single or song released in 2000 or later, most famous first
    seeds: seedQuery(`{ SELECT DISTINCT ?s WHERE {
        ?song wdt:P175 ?s ; wdt:P31 ?t ; wdt:P577 ?d .
        VALUES ?t { wd:Q134556 wd:Q7366 }
        FILTER(YEAR(?d) >= 2000)
      } }`, 200),
    prompt: artist => `Name a song by ${artist}`,
    members: s => memberQuery(`?x wdt:P175 wd:${s} ; wdt:P31 ?t . VALUES ?t { wd:Q134556 wd:Q7366 }`),
  },
  'country-cities': {
    genre: 'Cities by Country',
    when: 'current',
    seeds: seedQuery('?s wdt:P31 wd:Q6256 .', 90),
    prompt: country => `Name a city in ${country}`,
    members: s => memberQuery(`?x wdt:P17 wd:${s} ; wdt:P31 ?t . VALUES ?t { wd:Q515 wd:Q1549591 wd:Q1637706 }`),
  },
};

async function run(name, { dryRun = false } = {}) {
  const t = TEMPLATES[name];
  if (!t) throw new Error(`Unknown template ${name}. Use --list.`);
  console.log(`\n== ${name}: preparing`);
  let items;
  if (t.items) items = await t.items();
  else {
    const seeds = t.seedList ? await t.seedList() : (await sparql(t.seeds)).map(b => ({ id: qid(v(b, 's')), name: v(b, 'name') }));
    items = seeds.map(s => ({ key: s.id.toLowerCase(), text: t.prompt(s.name), query: t.members(s.id) }));
  }
  console.log(`${items.length} prompts to try`);
  const prompts = [];
  for (const it of items) {
    let answers;
    try { answers = tierAnswers(rowsOf(await sparql(it.query))); } catch (e) { console.log(`  fail ${it.text}: ${e.message.slice(0, 80)}`); continue; }
    const ok = answers.length >= 20 && ['alex', 'meelad', 'gelo'].every(tt => answers.some(a => a.tier === tt));
    console.log(`  ${ok ? 'ok  ' : 'skip'} ${it.text}: ${answers.length} answers`);
    if (!ok) continue;
    prompts.push({ id: `gen-${name}-${it.key}`, text: it.text, when: it.when || t.when, generic: ['the'], answers });
    if (dryRun) { console.log(JSON.stringify(prompts[0], null, 1).slice(0, 1500)); return; }
  }
  // Split into small chunk files plus a manifest, so players only download what they play.
  const dir = `genres/gen-${name}`;
  await rm(`data/${dir}`, { recursive: true, force: true });
  await mkdir(`data/${dir}`, { recursive: true });
  const manifest = { prompts: [] };
  for (let i = 0; i < prompts.length; i += 20) {
    const chunk = `${dir}/${i / 20}.json`;
    const part = prompts.slice(i, i + 20);
    await writeFile(`data/${chunk}`, JSON.stringify(part));
    for (const p of part) manifest.prompts.push({ id: p.id, text: p.text, when: p.when, chunk, variants: variantKeys(p) });
  }
  const file = `genres/gen-${name}.manifest.json`;
  await writeFile(`data/${file}`, JSON.stringify(manifest));
  const index = JSON.parse(await readFile('data/index.json', 'utf8'));
  const gid = `gen-${name}`;
  index.genres = index.genres.filter(g => g.id !== gid);
  index.genres.push({ id: gid, name: t.genre, manifest: file });
  await writeFile('data/index.json', JSON.stringify(index, null, 2));
  console.log(`wrote data/${file}: ${prompts.length} prompts`);
}

const args = process.argv.slice(2);
if (args.includes('--list') || !args.length) {
  console.log('Templates:\n' + Object.keys(TEMPLATES).map(k => '  ' + k).join('\n'));
} else if (args.includes('--all')) {
  for (const k of Object.keys(TEMPLATES)) await run(k);
} else {
  const i = args.indexOf('--template');
  await run(args[i + 1], { dryRun: args.includes('--dry-run') });
}
