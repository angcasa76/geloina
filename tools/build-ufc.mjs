// Builds the UFC genre from UFCStats data (every UFC bout since UFC 1), with rarity tiers from
// fame: hand-ranked stars first, then title fights, main events, wins, fights and recency.
// Run from the repo root:  node tools/build-ufc.mjs
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { rankTiers, mergeAnswers, writeLazyGenre, parseCsv } from './lib/lists.mjs';
import { normalize } from '../js/normalize.js';

const SRC = 'https://raw.githubusercontent.com/Greco1899/scrape_ufc_stats/main/';
const CLASSES = ['Heavyweight', 'Light Heavyweight', 'Middleweight', 'Welterweight', 'Lightweight', 'Featherweight', 'Bantamweight', 'Flyweight',
  "Women's Strawweight", "Women's Flyweight", "Women's Bantamweight", "Women's Featherweight"];
const CURATED_BONUS = { alex: 20, meelad: 15, niall: 10, ryan: 5, triston: 5, gelo: 2 };
const slug = s => normalize(s).replace(/ /g, '-');

export function boutFighters(f) {
  const [a, b] = f.BOUT.split(/\s+vs\.?\s+/).map(s => s.trim());
  const [ra, rb] = (f.OUTCOME || '').trim().split('/');
  return [[a, ra || ''], [b, rb || '']];
}

const classOf = w => {
  const s = (w || '').replace(/\b(UFC|Interim|Title|Bout|Tournament|Ultimate Fighter \d+|Ultimate Fighter|TUF \d+)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  return [...CLASSES].sort((a, b) => b.length - a.length).find(c => s.toLowerCase().endsWith(c.toLowerCase()) && (c.startsWith('Women') || !/women/i.test(s))) || null;
};

export function buildUfcPrompts({ events, fights, fighters, curated = {}, aliases = {}, now }) {
  const year = new Map(events.map(e => [e.EVENT.trim(), new Date(e.DATE).getFullYear()]));
  const nick = new Map();
  for (const f of fighters) {
    const name = `${f.FIRST || ''} ${f.LAST || ''}`.trim();
    if (name && f.NICKNAME && f.NICKNAME.trim()) nick.set(normalize(name), f.NICKNAME.trim());
  }
  const P = new Map();
  const get = name => {
    const k = normalize(name);
    if (!P.has(k)) P.set(k, { name, fights: 0, wins: 0, title: 0, titleWins: 0, main: 0, years: new Set(), classes: new Set() });
    return P.get(k);
  };
  for (const f of fights) {
    const ev = f.EVENT.trim();
    const y = year.get(ev);
    const isTitle = /title/i.test(f.WEIGHTCLASS || '') && !/ultimate fighter|tuf/i.test(f.WEIGHTCLASS || '');
    const cls = classOf(f.WEIGHTCLASS);
    const headline = (ev.split(':')[1] || '').trim().toLowerCase();
    for (const [name, res] of boutFighters(f)) {
      if (!name) continue;
      const p = get(name);
      p.fights++;
      if (res === 'W') p.wins++;
      if (isTitle) { p.title++; if (res === 'W') p.titleWins++; }
      const last = name.split(' ').pop().toLowerCase();
      if (headline && headline.includes(last)) p.main++;
      if (y) p.years.add(y);
      if (cls) p.classes.add(cls);
    }
  }
  for (const p of P.values()) {
    const last = p.years.size ? Math.max(...p.years) : 0;
    p.last = last;
    const rec = last >= now - 1 ? 2 : last >= 2018 ? 1.4 : last >= 2010 ? 0.8 : last >= 2000 ? 0.3 : 0;
    p.score = (CURATED_BONUS[curated[normalize(p.name)]] || 0) + 1.5 * Math.min(p.titleWins, 8) + 0.6 * Math.min(p.title, 10)
      + 0.5 * Math.min(p.main, 15) + 0.12 * Math.min(p.wins, 30) + 0.05 * p.fights + rec;
  }
  const all = [...P.values()];
  const answersFor = list => {
    const sorted = [...list].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const tiers = rankTiers(sorted.length);
    return mergeAnswers(sorted.map((p, i) => {
      const al = [...(aliases[normalize(p.name)] || []), nick.get(normalize(p.name))].filter(Boolean);
      return al.length ? { name: p.name, tier: tiers[i], aliases: al } : { name: p.name, tier: tiers[i] };
    }));
  };
  const prompts = [];
  const BROAD = new Set(['any']);
  const add = (key, text, when, answers) => {
    if (answers.length >= 20) prompts.push({ id: `gen-ufc-${key}`, text, when, surnames: true, ...(BROAD.has(key) && { broad: true }), answers });
  };
  add('any', 'Name a UFC fighter', 'all-time', answersFor(all));
  add('recent', `Name a UFC fighter who has fought since ${now - 1}`, `since ${now - 1}`, answersFor(all.filter(p => p.last >= now - 1)));
  add('champion', 'Name a UFC champion (undisputed or interim)', 'all-time', answersFor(all.filter(p => p.titleWins > 0)));
  add('title-fight', 'Name a fighter who has fought for a UFC title', 'all-time', answersFor(all.filter(p => p.title > 0)));
  add('headliner', 'Name a fighter who has headlined a UFC event', 'all-time', answersFor(all.filter(p => p.main > 0)));
  add('women', 'Name a female UFC fighter', 'all-time', answersFor(all.filter(p => [...p.classes].some(c => c.startsWith('Women')))));
  for (const c of CLASSES) add(`class-${slug(c)}`, `Name a UFC ${c.replace(/^Women's /, "women's ").toLowerCase()} (any era)`, 'all-time', answersFor(all.filter(p => p.classes.has(c))));
  for (let d = 1990; d <= Math.floor(now / 10) * 10; d += 10) {
    add(`decade-${d}`, `Name a UFC fighter from the ${d}s`, `${d}-${d + 9}`, answersFor(all.filter(p => [...p.years].some(y => y >= d && y <= d + 9))));
  }
  return prompts;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
  const cache = `${root}/tools/.cache/ufc`;
  await mkdir(cache, { recursive: true });
  const load = async f => {
    const path = `${cache}/${f}`;
    try { await access(path); } catch {
      console.log(`downloading ${f}...`);
      const res = await fetch(SRC + f);
      if (!res.ok) throw new Error(`download failed: ${f} ${res.status}`);
      await writeFile(path, await res.text());
    }
    return parseCsv(await readFile(path, 'utf8'));
  };
  const [events, fights, fighters] = await Promise.all(['ufc_event_details.csv', 'ufc_fight_results.csv', 'ufc_fighter_details.csv'].map(load));
  // Hand-ranked stars (from the original curated prompts) go first.
  const { tiers: curated, aliases } = JSON.parse(await readFile(`${root}/tools/data/ufc-curated.json`, 'utf8'));
  const now = new Date().getFullYear();
  const prompts = buildUfcPrompts({ events, fights, fighters, curated, aliases, now });
  const { file } = await writeLazyGenre(root, { id: 'gen-ufc', name: 'UFC (every fighter)', prompts });
  console.log(`wrote data/${file}: ${prompts.length} prompts, ${prompts.reduce((n, p) => n + p.answers.length, 0)} answers`);
  for (const p of prompts) console.log(`  ${p.answers.length}  ${p.text}`);
}
