// Builds the NFL genre from nflverse data (every roster since 1920), with rarity tiers from
// fame: hand-ranked stars first, then career production since 1999, seasons in the league,
// draft slot, position and how recently they played. Run from the repo root:
//   node tools/build-nfl.mjs
// Downloads the data once into tools/.cache/nfl (public nflverse releases on GitHub).
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { rankTiers, nameAliases, mergeAnswers, writeLazyGenre, parseCsv } from './lib/lists.mjs';
import { normalize } from '../js/normalize.js';

const REL = 'https://github.com/nflverse/nflverse-data/releases/download/';
const FIRST = 1920;

export const FRANCHISES = {
  ARI: 'Arizona Cardinals', ATL: 'Atlanta Falcons', BAL: 'Baltimore Ravens', BUF: 'Buffalo Bills', CAR: 'Carolina Panthers',
  CHI: 'Chicago Bears', CIN: 'Cincinnati Bengals', CLE: 'Cleveland Browns', DAL: 'Dallas Cowboys', DEN: 'Denver Broncos',
  DET: 'Detroit Lions', GB: 'Green Bay Packers', HOU: 'Houston Texans', IND: 'Indianapolis Colts', JAX: 'Jacksonville Jaguars',
  KC: 'Kansas City Chiefs', LV: 'Las Vegas Raiders', LAC: 'Los Angeles Chargers', LA: 'Los Angeles Rams', MIA: 'Miami Dolphins',
  MIN: 'Minnesota Vikings', NE: 'New England Patriots', NO: 'New Orleans Saints', NYG: 'New York Giants', NYJ: 'New York Jets',
  PHI: 'Philadelphia Eagles', PIT: 'Pittsburgh Steelers', SF: 'San Francisco 49ers', SEA: 'Seattle Seahawks', TB: 'Tampa Bay Buccaneers',
  TEN: 'Tennessee Titans', WAS: 'Washington Commanders',
};
// How the prompt names a franchise that moved or was renamed.
const PROMPT_NAME = {
  ARI: 'the Cardinals (Chicago, St. Louis or Arizona)', LV: 'the Raiders (Oakland, Los Angeles or Las Vegas)',
  LAC: 'the Chargers (San Diego or Los Angeles)', LA: 'the Rams (Los Angeles or St. Louis)', IND: 'the Colts (Baltimore or Indianapolis)',
  TEN: 'the Tennessee Titans or Houston Oilers', KC: 'the Kansas City Chiefs', NE: 'the New England Patriots', WAS: 'the Washington Commanders (any name)',
};

// Today's franchise for a team code in a given season, or null for defunct teams.
export function franchiseOf(team, season) {
  switch (team) {
    case 'CHC': case 'PHO': case 'ARZ': return 'ARI';
    case 'STL': return season >= 1960 && season <= 1987 ? 'ARI' : season >= 1995 ? 'LA' : null;
    case 'SL': case 'RAM': return 'LA';
    case 'LA': return season === 1960 ? 'LAC' : season >= 1946 ? 'LA' : null;
    case 'BAL': return season <= 1983 ? (season >= 1953 ? 'IND' : null) : season >= 1996 ? 'BAL' : null;
    case 'BLT': return 'BAL';
    case 'HOU': return season <= 1996 ? 'TEN' : 'HOU';
    case 'HST': return 'HOU';
    case 'CLV': return 'CLE';
    case 'CLE': return season >= 1946 ? 'CLE' : null;
    case 'OAK': case 'RAI': case 'LV': return 'LV';
    case 'SD': case 'LAC': return 'LAC';
    case 'BOS': return season >= 1960 ? 'NE' : null;
    case 'TEX': return 'KC';
    case 'KC': return season >= 1963 ? 'KC' : null;
    case 'NYT': return 'NYJ';
    case 'BUF': return season >= 1960 ? 'BUF' : null;
    case 'CIN': return season >= 1968 ? 'CIN' : null;
    case 'MIA': return season >= 1966 ? 'MIA' : null;
    case 'MIN': return season >= 1961 ? 'MIN' : null;
    case 'DAL': return season >= 1960 ? 'DAL' : null;
    case 'DET': return season >= 1934 ? 'DET' : null;
    case 'WAS': return season >= 1937 ? 'WAS' : null;
    case 'CHB': case 'CHS': case 'DEC': return 'CHI';
    case 'P-P': return 'PHI';
    default: return FRANCHISES[team] ? team : null;
  }
}

const OFF_ROSTER = new Set(['DEV', 'CUT', 'RET', 'UFA', 'RFA', 'NWT', 'TRC', 'TRD', 'TRT', 'EXE', 'E14']);
const POS = {
  qb: { text: 'Name an NFL quarterback', test: p => p === 'QB' },
  rb: { text: 'Name an NFL running back', test: p => ['RB', 'FB', 'HB'].includes(p) },
  wr: { text: 'Name an NFL wide receiver', test: p => p === 'WR' },
  te: { text: 'Name an NFL tight end', test: p => p === 'TE' },
  ol: { text: 'Name an NFL offensive lineman', test: p => ['OL', 'T', 'G', 'C', 'OT', 'OG'].includes(p) },
  defense: { text: 'Name an NFL defensive player', test: p => ['DB', 'DL', 'LB', 'CB', 'DE', 'OLB', 'DT', 'SS', 'FS', 'MLB', 'ILB', 'NT', 'S', 'SAF', 'DEF'].includes(p) },
  kicker: { text: 'Name an NFL kicker or punter', test: p => ['K', 'P', 'PK'].includes(p) },
};
const POS_BONUS = { QB: 1.5, RB: 0.7, WR: 0.7, TE: 0.3, K: -1.5, P: -1.5, LS: -2, OL: -0.5, T: -0.5, G: -0.5, C: -0.5 };
const CURATED_BONUS = { alex: 20, meelad: 15, niall: 10, ryan: 5, triston: 5, gelo: 2 };
const slug = s => normalize(s).replace(/ /g, '-');

export function buildNflPrompts({ rows, players, stats, curated = {}, aliases = {}, now }) {
  const draft = new Map(players.map(p => [p.gsis_id, p]));
  const prod = new Map();
  for (const s of stats) {
    if (s.season_type && s.season_type !== 'REG') continue;
    prod.set(s.player_id, (prod.get(s.player_id) || 0) + (+s.fantasy_points_ppr || 0));
  }
  // One person per id (or per name when old rosters have no id).
  const P = new Map();
  for (const r of rows) {
    if (OFF_ROSTER.has(r.status)) continue;
    const season = +r.season;
    const fr = franchiseOf(r.team, season);
    const name = (r.full_name || '').trim();
    if (!name) continue;
    const key = r.gsis_id || `name:${normalize(name)}`;
    let p = P.get(key);
    if (!p) P.set(key, p = { name, gsis: r.gsis_id, seasons: new Set(), teams: new Map(), pos: new Map(), colleges: new Set() });
    p.seasons.add(season);
    if (fr) p.teams.set(fr, (p.teams.get(fr) || 0) + 1);
    p.pos.set(r.position, (p.pos.get(r.position) || 0) + 1);
    if (r.college && r.college !== 'NA') p.colleges.add(r.college.trim());
  }
  for (const p of P.values()) {
    const last = Math.max(...p.seasons);
    p.last = last;
    p.mainPos = [...p.pos].sort((a, b) => b[1] - a[1])[0][0];
    const d = draft.get(p.gsis);
    const round = d ? +d.draft_round || 0 : 0;
    const pick = d ? +d.draft_pick || 0 : 0;
    const rec = last >= 2020 ? 2 : last >= 2010 ? 1.4 : last >= 2000 ? 0.8 : last >= 1990 ? 0.3 : 0;
    p.score = (CURATED_BONUS[curated[normalize(p.name)]] || 0)
      + 1.2 * Math.log1p(Math.max(0, prod.get(p.gsis) || 0)) / Math.log1p(4000) * 4
      + 0.25 * Math.min(p.seasons.size, 18) + (POS_BONUS[p.mainPos] || 0) + rec
      + (round === 1 ? 1 : round === 2 ? 0.4 : 0) + (pick && pick <= 10 ? 0.5 : 0);
  }
  const people = [...P.values()];
  const answersFor = (list, score = p => p.score) => {
    const sorted = [...list].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
    const tiers = rankTiers(sorted.length);
    return mergeAnswers(sorted.map((p, i) => {
      const al = [...nameAliases(p.name), ...(aliases[normalize(p.name)] || [])];
      return al.length ? { name: p.name, tier: tiers[i], aliases: al } : { name: p.name, tier: tiers[i] };
    }));
  };
  const prompts = [];
  const broad = key => key === 'any';
  const add = (key, text, when, answers) => {
    if (answers.length >= 20) prompts.push({ id: `gen-nfl-${key}`, text, when, surnames: true, ...(broad(key) && { broad: true }), answers });
  };

  for (const fr of Object.keys(FRANCHISES)) {
    const list = people.filter(p => p.teams.has(fr));
    const max = Math.max(1, ...list.map(p => p.teams.get(fr)));
    add(`team-${fr.toLowerCase()}`, `Name a player who has played for ${PROMPT_NAME[fr] || 'the ' + FRANCHISES[fr]}`, 'all-time',
      answersFor(list, p => p.score + 3 * p.teams.get(fr) / max));
  }
  add('any', 'Name an NFL player', 'all-time', answersFor(people));
  add('current', 'Name a current NFL player', 'current', answersFor(people.filter(p => p.seasons.has(now))));
  for (const [k, { text, test }] of Object.entries(POS)) add(`pos-${k}`, text, 'all-time', answersFor(people.filter(p => test(p.mainPos))));
  for (let d = 1960; d <= Math.floor(now / 10) * 10; d += 10) {
    add(`decade-${d}`, `Name an NFL player from the ${d}s`, `${d}-${d + 9}`, answersFor(people.filter(p => [...p.seasons].some(s => s >= d && s <= d + 9))));
  }
  const colleges = new Map();
  for (const p of people) for (const c of p.colleges) colleges.set(c, [...(colleges.get(c) || []), p]);
  for (const [c, list] of [...colleges].sort((a, b) => b[1].length - a[1].length).slice(0, 30)) {
    if (list.length < 40) break;
    add(`college-${slug(c)}`, `Name an NFL player who went to ${c}`, 'all-time', answersFor(list));
  }
  return prompts;
}

async function cached(cache, file, url) {
  const path = `${cache}/${file}`;
  try { await access(path); } catch {
    console.log(`downloading ${file}...`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download failed: ${file} ${res.status}`);
    await writeFile(path, await res.text());
  }
  return parseCsv(await readFile(path, 'utf8'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  const cache = `${root}/tools/.cache/nfl`;
  await mkdir(cache, { recursive: true });
  const now = new Date().getMonth() >= 8 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  const rows = [];
  for (let y = FIRST; y <= now; y++) {
    try { rows.push(...await cached(cache, `roster_${y}.csv`, `${REL}rosters/roster_${y}.csv`)); } catch (e) { console.log(`  no roster for ${y}`); }
  }
  const players = await cached(cache, 'players.csv', `${REL}players/players.csv`);
  const stats = await cached(cache, 'player_stats_season.csv', `${REL}player_stats/player_stats_season.csv`);
  // Hand-ranked stars (from the original curated prompts) go first.
  const { tiers: curated, aliases } = JSON.parse(await readFile(`${root}/tools/data/nfl-curated.json`, 'utf8'));
  const prompts = buildNflPrompts({ rows, players, stats, curated, aliases, now });
  const { file, chunks } = await writeLazyGenre(root, { id: 'gen-nfl', name: 'NFL (every player)', prompts });
  console.log(`wrote data/${file}: ${prompts.length} prompts, ${prompts.reduce((n, p) => n + p.answers.length, 0)} answers, ${chunks} chunks`);
  for (const p of [...prompts].sort((a, b) => b.answers.length - a.answers.length).slice(0, 4)) console.log(`  ${p.answers.length}  ${p.text}`);
}
