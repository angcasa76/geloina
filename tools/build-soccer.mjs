// Builds the soccer genre from Wikidata: every club that has played in 13 top leagues and every
// player Wikidata lists for those clubs. Rarity comes from fame (how many Wikipedia language
// editions have a page on the player or club), with hand-ranked stars on top.
// Run from the repo root:  node tools/build-soccer.mjs   (queries are cached in tools/.cache/wikidata)
import { readFile } from 'node:fs/promises';
import { rankTiers, mergeAnswers, writeLazyGenre } from './lib/lists.mjs';
import { createWikidata, qid } from './lib/wikidata.mjs';
import { normalize } from '../js/normalize.js';

export const LEAGUES = [
  ['Q9448', 'the Premier League'], ['Q19510', 'the EFL Championship'], ['Q324867', 'La Liga'], ['Q15804', 'Serie A'], ['Q82595', 'the Bundesliga'],
  ['Q13394', 'Ligue 1'], ['Q167541', 'the Eredivisie'], ['Q182994', 'the Primeira Liga'], ['Q216022', 'the Belgian Pro League'], ['Q485568', 'the Süper Lig'],
  ['Q18543', 'MLS'], ['Q206813', 'the Brasileirão'], ['Q255633', 'the Saudi Pro League'],
];
const an = w => (/^[AEIOU]|^(MLS|EFL|FA)\b/.test(w) ? 'an' : 'a');
const POSITIONS = { Q201330: 'goalkeeper', Q336286: 'defender', Q193592: 'midfielder', Q280658: 'forward' };
const NATIONS = { Q155: 'Brazilian', Q414: 'Argentine', Q142: 'French', Q29: 'Spanish', Q183: 'German', Q45: 'Portuguese', Q29999: 'Dutch', Q145: 'British',
  Q38: 'Italian', Q31: 'Belgian', Q30: 'American', Q16: 'Canadian', Q1033: 'Nigerian', Q1041: 'Senegalese', Q1008: 'Ivorian',
  Q17: 'Japanese', Q884: 'South Korean', Q96: 'Mexican', Q77: 'Uruguayan', Q739: 'Colombian', Q224: 'Croatian', Q403: 'Serbian', Q1028: 'Moroccan',
  Q117: 'Ghanaian', Q35: 'Danish', Q34: 'Swedish', Q22: 'Scottish', Q27: 'Irish', Q25: 'Welsh', Q36: 'Polish', Q43: 'Turkish', Q851: 'Saudi',
  Q262: 'Algerian', Q1009: 'Cameroonian', Q79: 'Egyptian', Q298: 'Chilean', Q20: 'Norwegian', Q39: 'Swiss', Q40: 'Austrian', Q213: 'Czech',
  Q41: 'Greek', Q212: 'Ukrainian', Q159: 'Russian', Q408: 'Australian' };
const CURATED_BONUS = { alex: 20, meelad: 15, niall: 10, ryan: 5, triston: 5, gelo: 2 };
const CLUB_WORDS = /^(the|united|city|town|club|fc|afc|cf|sc|real|sporting|athletic|atletico|rovers|wanderers|albion|county|football|soccer|inter|ac|as|ss|us|fk|sk|sv|vfb|vfl|tsg|rb|cd|ud|sd|ca|ec|se|cr)$/i;

const KEEP_CLUB = new Set(['AC Milan', 'AS Monaco']);
export const cleanClub = name => KEEP_CLUB.has(name) ? name : name
  .replace(/\s*\((men|football club|soccer|club)\)$/i, '')
  .replace(/\s+(F\.?\s?C\.?|A\.?F\.?C\.?|C\.?F\.?|S\.?C\.?|E\.?C\.?|SC|FC|CF|AFC|EC)$/i, '')
  .replace(/^(\d\.\s*)?(F\.?C\.?|A\.?C\.?|U\.?S\.?|S\.?S\.?|A\.?S\.?)\s+/i, '')
  .replace(/^(F\.?C\.?|A\.?F\.?C\.?|C\.?F\.?)\s+/i, '').trim();

// Wikidata's other names are noisy: keep only ones that could not be mistaken for another answer.
export function goodAliases(name, alts, { club = false } = {}) {
  const n = normalize(name);
  return [...new Set(alts.map(a => a.trim()))].filter(a => {
    const k = normalize(a);
    if (!k || k === n || a.length < 4 || a.length > 40 || /\d{3,}/.test(a)) return false;
    if (club) return !k.split(' ').every(w => CLUB_WORDS.test(w)) && k.split(' ').length <= 4;
    // a person's other names must share a word with the real name, or be a one-word nickname
    const words = new Set(n.split(' '));
    return k.split(' ').length === 1 || k.split(' ').some(w => w.length > 2 && words.has(w));
  }).slice(0, 4);
}

const clubsQuery = lg => `SELECT DISTINCT ?club ?name ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) (GROUP_CONCAT(DISTINCT ?col; separator="|") AS ?cols) WHERE {
  { ?club p:P118/ps:P118 wd:${lg} } UNION { ?s wdt:P3450 wd:${lg} ; wdt:P1923 ?club }
  ?club wdt:P31 wd:Q476028 ; wikibase:sitelinks ?links ; rdfs:label ?name FILTER(LANG(?name) = "en")
  OPTIONAL { ?club skos:altLabel ?alt FILTER(LANG(?alt) = "en") }
  OPTIONAL { ?club wdt:P6364 ?c . ?c rdfs:label ?col FILTER(LANG(?col) = "en") }
} GROUP BY ?club ?name ?links`;
const playersQuery = club => `SELECT ?p ?name ?links (GROUP_CONCAT(DISTINCT ?alt; separator="|") AS ?alts) (GROUP_CONCAT(DISTINCT ?pos; separator="|") AS ?poss) (GROUP_CONCAT(DISTINCT ?cit; separator="|") AS ?cits) WHERE {
  ?p wdt:P54 wd:${club} ; wdt:P106 wd:Q937857 ; wikibase:sitelinks ?links ; rdfs:label ?name FILTER(LANG(?name) = "en")
  OPTIONAL { ?p skos:altLabel ?alt FILTER(LANG(?alt) = "en") }
  OPTIONAL { ?p wdt:P413 ?pp . ?pp wdt:P279* ?pos . VALUES ?pos { wd:Q201330 wd:Q336286 wd:Q193592 wd:Q280658 } }
  OPTIONAL { ?p wdt:P27 ?cit }
} GROUP BY ?p ?name ?links`;
const TROPHIES = [['Q18756', 'UEFA Champions League'], ['Q18760', 'UEFA Europa League'], ['Q11151', 'FA Cup'], ['Q11152', 'EFL Cup'],
  ['Q483794', 'Copa del Rey'], ['Q169918', 'Coppa Italia'], ['Q150880', 'DFB-Pokal'], ['Q212412', 'Coupe de France'], ['Q184795', 'Copa Libertadores'],
  ['Q216858', 'KNVB Cup'], ['Q29224', 'Taça de Portugal']];
const winnersQuery = comp => `SELECT DISTINCT ?club WHERE { { ?s wdt:P3450 wd:${comp} ; wdt:P1346 ?club } UNION { wd:${comp} wdt:P1346 ?club } ?club wdt:P31 wd:Q476028 }`;

export function buildSoccerPrompts({ leagueClubs, clubPlayers, winners = {}, curated = {}, curatedAliases = {} }) {
  const clubs = new Map();
  for (const [lg, rows] of Object.entries(leagueClubs)) for (const r of rows) {
    const id = qid(r.club);
    const c = clubs.get(id) || { id, name: cleanClub(r.name), full: r.name, links: +r.links, alts: new Set(), leagues: new Set(), colours: new Set() };
    (r.alts || '').split('|').filter(Boolean).forEach(a => c.alts.add(a));
    (r.cols || '').split('|').filter(Boolean).forEach(x => c.colours.add(x.toLowerCase()));
    c.leagues.add(lg);
    clubs.set(id, c);
  }
  const players = new Map();
  for (const [club, rows] of Object.entries(clubPlayers)) for (const r of rows) {
    const id = qid(r.p);
    const p = players.get(id) || { id, name: r.name, links: +r.links, alts: (r.alts || '').split('|').filter(Boolean), pos: new Set(), cit: new Set(), clubs: new Set() };
    (r.poss || '').split('|').filter(Boolean).forEach(x => POSITIONS[qid(x)] && p.pos.add(POSITIONS[qid(x)]));
    (r.cits || '').split('|').filter(Boolean).forEach(x => p.cit.add(qid(x)));
    p.clubs.add(club);
    players.set(id, p);
  }
  const fame = x => (CURATED_BONUS[curated[normalize(x.name)]] || 0) + Math.log1p(x.links) * 2;
  const answers = (list, { club = false } = {}) => {
    const sorted = [...list].sort((a, b) => fame(b) - fame(a) || a.name.localeCompare(b.name));
    const t = rankTiers(sorted.length);
    return mergeAnswers(sorted.map((x, i) => {
      const al = goodAliases(x.name, [...(club ? [x.full] : []), ...x.alts, ...(curatedAliases[normalize(x.name)] || [])], { club });
      return al.length ? { name: x.name, tier: t[i], aliases: al } : { name: x.name, tier: t[i] };
    }));
  };
  const prompts = [];
  const add = (id, text, list, extra = {}) => {
    const a = answers(list, extra);
    if (a.length >= 20) prompts.push({ id: `gen-soccer-${id}`, text, when: extra.when || 'all-time', ...(extra.club ? { generic: ['fc', 'afc', 'cf', 'the'] } : { surnames: true }), ...(extra.broad && { broad: true }), answers: a });
  };
  const all = [...players.values()];
  add('player', 'Name a soccer player (from a top league)', all, { broad: true });
  for (const [pos, label] of [['forward', 'forward or striker'], ['midfielder', 'midfielder'], ['defender', 'defender'], ['goalkeeper', 'goalkeeper']]) {
    add(`pos-${pos}`, `Name a soccer ${label}`, all.filter(p => p.pos.has(pos)));
  }
  add('club', 'Name a soccer club (from a top league)', [...clubs.values()], { club: true, broad: true });
  for (const [lg, name] of LEAGUES) {
    const lc = [...clubs.values()].filter(c => c.leagues.has(lg));
    add(`league-${lg.toLowerCase()}-clubs`, `Name a club that has played in ${name}`, lc, { club: true });
    const ids = new Set(lc.map(c => c.id));
    add(`league-${lg.toLowerCase()}-players`, `Name a player who has played for a club from ${name}`, all.filter(p => [...p.clubs].some(c => ids.has(c))));
  }
  // roster prompts only for clubs people have heard of (lots of Wikipedia editions)
  for (const c of [...clubs.values()].filter(c => c.links >= 60).sort((a, b) => b.links - a.links)) {
    add(`club-${c.id.toLowerCase()}`, `Name a player who has played for ${c.name}`, all.filter(p => p.clubs.has(c.id)));
  }
  for (const [q, demonym] of Object.entries(NATIONS)) add(`nation-${q.toLowerCase()}`, `Name ${an(demonym)} ${demonym} soccer player`, all.filter(p => p.cit.has(q)));
  for (const colour of ['red', 'blue', 'white', 'black', 'yellow', 'green', 'orange', 'claret', 'sky blue', 'purple']) {
    add(`colour-${colour.replace(' ', '-')}`, `Name a soccer club whose colours include ${colour}`, [...clubs.values()].filter(c => c.colours.has(colour)), { club: true });
  }
  for (const [q, name] of TROPHIES) {
    const won = new Set((winners[q] || []).map(r => qid(r.club)));
    add(`won-${q.toLowerCase()}`, `Name a club that has won the ${name}`, [...clubs.values()].filter(c => won.has(c.id)), { club: true });
  }
  // players who played for both of two famous clubs
  const big = [...clubs.values()].sort((a, b) => b.links - a.links).slice(0, 24);
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
    const [a, b] = [big[i], big[j]];
    add(`both-${a.id.toLowerCase()}-${b.id.toLowerCase()}`, `Name a player who has played for both ${a.name} and ${b.name}`, all.filter(p => p.clubs.has(a.id) && p.clubs.has(b.id)));
  }
  return prompts;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  const sparql = createWikidata(`${root}/tools/.cache/wikidata`, { concurrency: 4 });
  const leagueClubs = {};
  for (const [lg, name] of LEAGUES) {
    leagueClubs[lg] = await sparql(clubsQuery(lg));
    console.log(`${name}: ${leagueClubs[lg].length} clubs`);
  }
  const ids = [...new Set(Object.values(leagueClubs).flat().map(r => qid(r.club)))];
  const clubPlayers = {};
  let done = 0;
  await Promise.all(ids.map(async id => {
    try { clubPlayers[id] = await sparql(playersQuery(id)); } catch (e) { console.log(`  failed ${id}: ${e.message.slice(0, 80)}`); }
    if (++done % 50 === 0) console.log(`  players: ${done}/${ids.length} clubs`);
  }));
  const winners = {};
  for (const [q] of TROPHIES) winners[q] = await sparql(winnersQuery(q));
  const { tiers: curated, aliases: curatedAliases } = JSON.parse(await readFile(`${root}/tools/data/soccer-curated.json`, 'utf8'));
  const prompts = buildSoccerPrompts({ leagueClubs, clubPlayers, winners, curated, curatedAliases });
  const { file, chunks } = await writeLazyGenre(root, { id: 'gen-soccer', name: 'Soccer (every player)', prompts });
  console.log(`wrote data/${file}: ${prompts.length} prompts, ${prompts.reduce((n, p) => n + p.answers.length, 0)} answers, ${chunks} chunks`);
}
