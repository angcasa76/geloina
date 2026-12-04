// Builds the NBA genre from Basketball Reference data (every player in league history),
// with rarity tiers from fame: career points, All-Star and All-NBA picks, MVPs, the Hall of
// Fame and how recently they played. Run from the repo root:
//   node tools/build-nba.mjs
// Downloads the data once into tools/.cache (a public GitHub mirror of Basketball Reference).
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { rankTiers, nameAliases, mergeAnswers, writeLazyGenre, parseCsv } from './lib/lists.mjs';
import { normalize } from '../js/normalize.js';

const SRC = 'https://raw.githubusercontent.com/sumitrodatta/bball-reference-datasets/master/Data/';
const FILES = { totals: 'Player Totals', abbrev: 'Team Abbrev', career: 'Player Career Info', allstars: 'All-Star Selections', teams: 'End of Season Teams', awards: 'Player Award Shares' };

export { parseCsv };

const COLLEGE_NAME = { UNC: 'North Carolina', USC: 'USC', LSU: 'LSU', UCLA: 'UCLA', UConn: 'UConn', UNLV: 'UNLV', 'NC State': 'NC State' };
const slug = s => normalize(s).replace(/ /g, '-');
const num = x => (x === '' || x === 'NA' ? 0 : +x || 0);
const isCombined = team => /^\dTM$|^TOT$/.test(team);
const NBA = new Set(['NBA', 'BAA']);

export function buildNbaPrompts({ totals, abbrev, career, allstars, teams, awards, now, aliases = {} }) {
  const teamName = new Map(abbrev.map(a => [`${a.season}|${a.lg}|${a.abbreviation}`, a.team]));
  const rows = totals.filter(r => !isCombined(r.team)).map(r => ({ ...r, season: +r.season, g: num(r.g), pts: num(r.pts), trb: num(r.trb), ast: num(r.ast), x3p: num(r.x3p), tname: teamName.get(`${r.season}|${r.lg}|${r.team}`) }));
  const P = new Map();
  for (const r of rows) {
    let p = P.get(r.player_id);
    if (!p) P.set(r.player_id, p = { id: r.player_id, name: r.player, pts: 0, nbaPts: 0, trb: 0, ast: 0, x3p: 0, last: 0, nba: false, seasons: new Set(), asg: 0, alln: 0, mvp: 0, hof: false, pos: '', colleges: [] });
    p.pts += r.pts; p.last = Math.max(p.last, r.season); p.seasons.add(r.season);
    if (NBA.has(r.lg)) { p.nba = true; p.nbaPts += r.pts; p.trb += r.trb; p.ast += r.ast; p.x3p += r.x3p; }
  }
  for (const a of allstars) if (P.has(a.player_id)) P.get(a.player_id).asg++;
  for (const t of teams) if (/All-(NBA|ABA)/.test(t.type) && P.has(t.player_id)) P.get(t.player_id).alln++;
  for (const a of awards) if (/^(nba|aba) mvp$/.test(a.award) && a.winner === 'TRUE' && P.has(a.player_id)) P.get(a.player_id).mvp++;
  for (const c of career) {
    const p = P.get(c.player_id);
    if (!p) continue;
    p.hof = c.hof === 'TRUE'; p.pos = c.pos || '';
    p.colleges = (c.colleges || '').split(',').map(s => s.trim()).filter(s => s && s !== 'NA');
  }
  for (const p of P.values()) {
    // Recent players are far more top of mind for most people than early-era stars.
    const rec = p.last >= 2020 ? 3 : p.last >= 2010 ? 2.2 : p.last >= 2000 ? 1.3 : p.last >= 1990 ? 0.6 : p.last >= 1980 ? 0.2 : p.last >= 1970 ? 0 : -0.6;
    p.score = 4 * Math.log1p(Math.max(p.pts, 0)) / Math.log1p(40000) + 0.35 * Math.min(p.asg, 15) + 0.25 * Math.min(p.alln, 15) + p.mvp + 1.5 * p.hof + rec;
  }

  const answersFor = (players, score = p => p.score) => {
    const sorted = [...players].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
    const tiers = rankTiers(sorted.length);
    return mergeAnswers(sorted.map((p, i) => {
      const al = [...nameAliases(p.name), ...(aliases[normalize(p.name)] || [])];
      return al.length ? { name: p.name, tier: tiers[i], aliases: al } : { name: p.name, tier: tiers[i] };
    }));
  };
  const prompts = [];
  const BROAD = new Set(['any']);
  const add = (key, text, when, answers) => {
    if (answers.length >= 20) prompts.push({ id: `gen-nba-${key}`, text, when, surnames: true, ...(BROAD.has(key) && { broad: true }), answers });
  };
  const nbaPlayers = [...P.values()].filter(p => p.nba);

  // Every team name since 1976, with players who were there longest or were biggest stars first.
  const byTeam = new Map();
  for (const r of rows) {
    if (r.lg !== 'NBA' || !r.tname) continue;
    let t = byTeam.get(r.tname);
    if (!t) byTeam.set(r.tname, t = { last: 0, pts: new Map() });
    t.last = Math.max(t.last, r.season);
    t.pts.set(r.player_id, (t.pts.get(r.player_id) || 0) + Math.max(r.pts, 0));
  }
  for (const [name, t] of [...byTeam].sort((a, b) => b[1].last - a[1].last || a[0].localeCompare(b[0]))) {
    if (t.last < 1976) continue;
    const max = Math.max(1, ...t.pts.values());
    const players = [...t.pts.keys()].map(id => P.get(id));
    add(`team-${slug(name)}`, `Name a player who has played for the ${name}`, 'all-time',
      answersFor(players, p => 6 * Math.sqrt(t.pts.get(p.id) / max) + 0.35 * p.score));
  }

  add('any', 'Name an NBA player', 'all-time', answersFor(nbaPlayers));
  add('current', 'Name a current NBA player', 'current', answersFor(nbaPlayers.filter(p => p.seasons.has(now))));
  for (let d = 1950; d <= Math.floor(now / 10) * 10; d += 10) {
    add(`decade-${d}`, `Name an NBA player from the ${d}s`, `${d}-${d + 9}`, answersFor(nbaPlayers.filter(p => [...p.seasons].some(s => s >= d && s <= d + 9))));
  }
  add('guard', 'Name an NBA guard', 'all-time', answersFor(nbaPlayers.filter(p => p.pos.includes('G'))));
  add('forward', 'Name an NBA forward', 'all-time', answersFor(nbaPlayers.filter(p => p.pos.includes('F'))));
  add('center', 'Name an NBA center', 'all-time', answersFor(nbaPlayers.filter(p => p.pos.includes('C'))));
  add('all-star', 'Name an NBA All-Star', 'all-time', answersFor(nbaPlayers.filter(p => p.asg > 0)));
  add('hof', 'Name a Hall of Famer who played in the NBA', 'all-time', answersFor(nbaPlayers.filter(p => p.hof)));
  add('pts-10k', 'Name an NBA player with 10,000 or more career points', 'all-time', answersFor(nbaPlayers.filter(p => p.nbaPts >= 10000)));
  add('reb-5k', 'Name an NBA player with 5,000 or more career rebounds', 'all-time', answersFor(nbaPlayers.filter(p => p.trb >= 5000)));
  add('ast-3k', 'Name an NBA player with 3,000 or more career assists', 'all-time', answersFor(nbaPlayers.filter(p => p.ast >= 3000)));
  add('3pt-1k', 'Name an NBA player with 1,000 or more career three-pointers', 'all-time', answersFor(nbaPlayers.filter(p => p.x3p >= 1000)));

  const colleges = new Map();
  for (const p of nbaPlayers) for (const c of p.colleges) colleges.set(c, [...(colleges.get(c) || []), p]);
  for (const [c, ps] of [...colleges].sort((a, b) => b[1].length - a[1].length)) {
    if (ps.length < 40) break;
    add(`college-${slug(c)}`, `Name an NBA player who went to ${COLLEGE_NAME[c] || c}`, 'all-time', answersFor(ps));
  }
  return prompts;
}

async function load(cache) {
  await mkdir(cache, { recursive: true });
  const out = {};
  for (const [k, f] of Object.entries(FILES)) {
    const path = `${cache}/${f}.csv`;
    try { await access(path); } catch {
      console.log(`downloading ${f}...`);
      const res = await fetch(SRC + encodeURIComponent(f) + '.csv');
      if (!res.ok) throw new Error(`download failed: ${f} ${res.status}`);
      await writeFile(path, await res.text());
    }
    out[k] = parseCsv(await readFile(path, 'utf8'));
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  const data = await load(`${root}/tools/.cache/bref`);
  const now = Math.max(...data.totals.map(r => +r.season));
  const aliases = JSON.parse(await readFile(`${root}/tools/data/nba-aliases.json`, 'utf8'));
  const prompts = buildNbaPrompts({ ...data, now, aliases });
  const { file, chunks } = await writeLazyGenre(root, { id: 'gen-nba', name: 'NBA (every player)', prompts });
  const answers = prompts.reduce((n, p) => n + p.answers.length, 0);
  console.log(`wrote data/${file}: ${prompts.length} prompts, ${answers} answers, ${chunks} chunk files`);
  const big = [...prompts].sort((a, b) => b.answers.length - a.answers.length).slice(0, 5);
  for (const p of big) console.log(`  ${p.answers.length}  ${p.text}`);
}
