import { normalize } from './normalize.js';
import { TIERS, retier } from './tiers.js';
import { makeStripper } from './match.js';
import { isValidWhen } from './timeline.js';
import { unpackPrompt } from './pack.js';

const TIER_IDS = new Set(TIERS.map(t => t.id));

// Loads data/index.json then every genre file. fetchJson(path) -> parsed JSON.
// If a bundled bank is present (single-file build), it is used instead.
export async function loadBank(fetchJson) {
  if (typeof globalThis !== 'undefined' && globalThis.__BANK__) return expandVariants(globalThis.__BANK__);
  const index = await fetchJson('data/index.json');
  const lists = await Promise.all(index.genres.map(async g => {
    if (g.manifest) {
      // Big generated genre: only ids and text now; answers load when a prompt is picked.
      const m = await fetchJson('data/' + g.manifest);
      return m.prompts.flatMap(e => [
        { id: e.id, genre: g.id, genreName: g.name, text: e.text, when: e.when, chunk: 'data/' + e.chunk, answers: null,
          ...(isGeneralEntry(e) ? { general: true } : {}) },
        ...(e.variants || (e.letters || []).map(L => 's:' + L)).map(key => ({
          id: variantId(e.id, key), family: e.id, genre: g.id, genreName: g.name, ...(isGeneralEntry(e) ? { general: true } : {}),
          text: variantText(e.text, key), when: e.when, chunk: 'data/' + e.chunk, variantKey: key, answers: null,
        })),
      ]);
    }
    const prompts = await fetchJson('data/' + g.file);
    return expandVariants(prompts.map(p => ({ ...p, genre: g.id, genreName: g.name })));
  }));
  return lists.flat();
}

// Fill in answers for picked prompts from big generated genres (no-op for loaded ones).
export async function hydrate(prompts, fetchJson) {
  const need = prompts.filter(p => !p.answers && p.chunk);
  const chunks = new Map();
  await Promise.all([...new Set(need.map(p => p.chunk))].map(async c => chunks.set(c, await fetchJson(c))));
  for (const p of need) {
    const baseId = p.family || p.id;
    const packed = chunks.get(p.chunk).find(b => b.id === baseId);
    const base = packed && unpackPrompt(packed);
    if (!base) throw new Error(`Prompt ${baseId} missing from ${p.chunk}`);
    const ranked = { ...base, answers: retier(base.answers) };
    const full = p.variantKey ? variantOf(ranked, p.variantKey) : ranked;
    p.answers = full.answers;
    p.generic = base.generic;
    p.reject = base.reject;
    p.surnames = base.surnames;
  }
  return prompts;
}

// "Name a ___ starting with B": derived from big prompts at load time (no extra files).
const NO_VARIANTS = /starting with|starts? with|rhyme|palindrome|letters or longer|silent letter|acronym|colou?r in its title|^Name a word/i;
export const MIN_VARIANT_ANSWERS = 10;

// Variant keys: "s:B" starts with B, "e:N" ends in N, "c:Z" has a Z, "dbl" double letter,
// "same" starts and ends with the same letter, "long" 3+ words, "short" 5 letters or fewer.
const RARE = ['z', 'x', 'q', 'j', 'k', 'v', 'w'];
const MIN_BASE_FOR_VARIANTS = 60;
const MIN_TWIST_ANSWERS = 20;
const PATTERN_PRIORITY = ['c:Z', 'c:X', 'c:Q', 'c:J', 'c:K', 'c:V', 'c:W', 'dbl', 'same', 'long', 'short'];
const MAX_PATTERNS = 6;
const letters = n => n.replace(/[^a-z]/g, '');

function keyTest(key) {
  const [kind, arg = ''] = key.split(':');
  const L = arg.toLowerCase();
  if (kind === 's') return n => n[0] === L;
  if (kind === 'e') return n => letters(n).slice(-1) === L;
  if (kind === 'c') return n => n.includes(L);
  if (kind === 'dbl') return n => /([a-z])\1/.test(n);
  if (kind === 'same') return n => { const l = letters(n); return l.length > 2 && l[0] === l[l.length - 1]; };
  if (kind === 'long') return n => n.split(' ').length >= 3;
  if (kind === 'short') return n => letters(n).length <= 5;
  return () => false;
}

const PEOPLE = /\b(player|person|singer|center|centre|guard|forward|striker|midfielder|defender|goalkeeper|keeper|quarterback|running back|receiver|tight end|lineman|kicker|punter|rapper|athlete|actor|character|author|novelist|painter|poet|president|coach|fighter|scientist|explorer|monarch|emperor|leader|astronaut|director|god|goddess|musician|villain|hero|superhero|minister|winner|MVP|champion|All-Star|Hall of Famer|astronomer|physicist|figure)s?\b/i;
// Twists read like normal prompts: "(like ...)" examples are dropped (they may not fit the twist),
// other notes in brackets move to the end.
export function variantText(text, key) {
  const notes = [];
  let main = text.replace(/\s*\(([^()]*)\)/g, (m, inner) => { if (!/^like\b/i.test(inner.trim())) notes.push(`(${inner})`); return ''; }).trim();
  const its = PEOPLE.test(main) ? 'their' : 'its';
  const [kind, arg] = key.split(':');
  const twist = {
    s: `${its === 'their' ? 'whose name starts' : 'that starts'} with the letter ${arg}`,
    e: `${its === 'their' ? 'whose name ends' : 'that ends'} in the letter ${arg}`,
    c: `with the letter ${arg} in ${its} name`,
    dbl: `with a double letter in ${its} name (like the LL in Allen)`,
    same: 'that starts and ends with the same letter',
    long: `with three or more words in ${its} name`,
    short: 'with a name of five letters or fewer',
  }[kind];
  if (!twist) return text;
  return [main, twist, ...notes].join(' ');
}

const variantId = (id, key) => `${id}~${key.startsWith('s:') ? key.slice(2) : key}`;

function filterAnswers(p, key) {
  const base = keyTest(key);
  // A name only counts if it fits with and without the prompt's generic words ("Wembley Stadium" does not end in M).
  const strip = makeStripper(p.generic);
  const test = n => base(n) && (!p.generic || base(strip(n) || n));
  const out = [];
  for (const a of p.answers) {
    const keep = [a.name, ...(a.aliases || [])].filter(n => test(normalize(n)));
    if (!keep.length) continue;
    const [first, ...aliases] = keep;
    const item = { name: first[0].toUpperCase() + first.slice(1), tier: a.tier };
    if (aliases.length) item.aliases = aliases;
    out.push(item);
  }
  return out;
}

// Only prompts marked broad (countries, cities, animals, any player...) get letter twists.
const isBroad = p => p.broad === true;
const allowsVariants = p => !p.family && p.variants !== false && isBroad(p) && !NO_VARIANTS.test(p.text) && Array.isArray(p.answers);

// All variant keys worth playing for this prompt.
export function variantKeys(p) {
  // One specific per prompt: twists only go on broad prompts, never on top of a team, decade, etc.
  if (!allowsVariants(p) || p.answers.length < MIN_BASE_FOR_VARIANTS) return [];
  const total = p.answers.length;
  const count = new Map();
  const n = key => { if (!count.has(key)) count.set(key, filterAnswers(p, key).length); return count.get(key); };
  const ok = key => n(key) >= MIN_TWIST_ANSWERS && n(key) <= total * 0.8;
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const starts = L.map(c => 's:' + c).filter(ok);
  const ends = L.map(c => 'e:' + c).filter(ok).sort((x, y) => n(x) - n(y));
  const patterns = PATTERN_PRIORITY.filter(ok);
  // a mix: a couple of rare letters, the shape twists, then an ending letter or two
  const contains = patterns.filter(k => k.startsWith('c:')).slice(0, 2);
  const shapes = patterns.filter(k => !k.startsWith('c:'));
  return [...starts, ...[...contains, ...shapes.slice(0, 2), ...ends.slice(0, 2), ...shapes.slice(2)].slice(0, MAX_PATTERNS)];
}

// Kept for older callers: starting letters only.
export function variantLetters(p) {
  return variantKeys(p).filter(k => k.startsWith('s:')).map(k => k.slice(2));
}

export function variantOf(p, key) {
  if (key.length === 1) key = 's:' + key.toUpperCase();
  const answers = filterAnswers(p, key);
  if (answers.length < MIN_VARIANT_ANSWERS) return null;
  return {
    id: variantId(p.id, key),
    family: p.id,
    genre: p.genre, genreName: p.genreName,
    text: variantText(p.text, key), when: p.when,
    generic: p.generic, reject: p.reject, surnames: p.surnames,
    answers: retier(answers),
  };
}

export function expandVariants(bank) {
  const ranked = bank.map(p => (Array.isArray(p.answers) ? { ...p, answers: retier(p.answers) } : p));
  const out = [...ranked];
  for (const p of ranked) for (const k of variantKeys(p)) out.push(variantOf(p, k));
  return out;
}

export function torontoDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = t => parts.find(p => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Order prompts so genres take turns (and families within a genre take turns),
// so a huge generated genre can't crowd out the hand-made ones.
export function balancedOrder(list, rng) {
  const genres = new Map();
  for (const p of list) {
    const g = p.genre || '';
    if (!genres.has(g)) genres.set(g, new Map());
    const fams = genres.get(g);
    const f = p.family || p.id;
    if (!fams.has(f)) fams.set(f, []);
    fams.get(f).push(p);
  }
  let order = shuffle([...genres.values()].map(fams => shuffle([...fams.values()].map(m => shuffle(m, rng)), rng)), rng);
  const out = [];
  while (order.length) {
    for (const fams of order) {
      const fam = fams.shift();
      out.push(fam.shift());
      if (fam.length) fams.push(fam);
    }
    order = shuffle(order.filter(f => f.length), rng);
  }
  return out;
}

// A dive takes one prompt from each broad category: sports, then space, then general knowledge,
// then nature, and so on. Every NBA, NFL, soccer, UFC and sport prompt is one category.
const CATEGORY = {
  nba: 'sports', 'gen-nba': 'sports', nfl: 'sports', 'gen-nfl': 'sports', soccer: 'sports', 'gen-soccer': 'sports',
  ufc: 'sports', 'gen-ufc': 'sports', sport: 'sports',
  space: 'space', nature: 'nature', science: 'science', body: 'science', technology: 'technology',
  geography: 'geography', history: 'history', 'mythology-religion': 'mythology',
  'film-tv': 'screen', characters: 'screen', anime: 'screen', music: 'music', 'music-modern': 'music',
  'arts-lit': 'art', language: 'language', food: 'food', transport: 'transport',
  'business-brands': 'brands', 'games-toys': 'games',
  everyday: 'general', oddballs: 'general', twists: 'general',
};
// General knowledge mixes topics; its sports questions still count as sports.
const SPORTY = /\b(World Cup|Euros|Copa America|Gold Cup|soccer|NBA|NFL|NHL|MLB|quarterback|Olympic)\b|Super Bowl(?! halftime)/i;
export function categoryOf(p) {
  const g = p.genre || '';
  const c = CATEGORY[g] || g.replace(/^gen-/, '');
  return c === 'general' && SPORTY.test(p.text || '') ? 'sports' : c;
}

// General-knowledge prompts: the broad ones ("Name an NBA player", "Name a country") and their
// letter twists, not a team, decade or stat. Only these may repeat a category in a dive.
const GENERAL_ID = /-(any|current)$/;
function isGeneralEntry(e) {
  return GENERAL_ID.test(e.id) || (e.variants || e.letters || []).length > 0;
}
export function isGeneral(p) {
  return p.general === true || p.broad === true || GENERAL_ID.test(p.family || p.id);
}

// Same 7 prompts for everyone on a given Toronto date, one per category.
// At most this many letter-twist prompts per dive; the rest are plain prompts.
const MAX_TWISTS = 2;

export function pickDaily(bank, dateStr, n = 7) {
  const sorted = [...bank].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const order = balancedOrder(sorted, mulberry32(fnv1a('geloina:' + dateStr)));
  const out = [];
  const perGenre = {};
  const fams = new Set();
  const take = p => { const g = categoryOf(p); perGenre[g] = (perGenre[g] || 0) + 1; fams.add(p.family || p.id); out.push(p); };
  const twistOk = p => !p.family || out.filter(o => o.family).length < MAX_TWISTS;
  for (const p of order) {
    if (perGenre[categoryOf(p)] || fams.has(p.family || p.id) || !twistOk(p)) continue;
    take(p);
    if (out.length === n) return out;
  }
  for (const p of order) { // fewer categories than prompts: a repeated one gets a general prompt
    if (out.length === n) return out;
    if (out.includes(p) || fams.has(p.family || p.id) || !isGeneral(p) || !twistOk(p)) continue;
    take(p);
  }
  for (const p of order) { // tiny banks: relax the genre cap
    if (out.length === n) break;
    if (!out.includes(p) && !fams.has(p.family || p.id)) { out.push(p); fams.add(p.family || p.id); }
  }
  return out;
}

// Endless dives: no prompt repeats until the whole bank has been seen.
export function createUnlimitedPicker(bank, seenIds = [], rng = Math.random) {
  const allIds = new Set(bank.map(p => p.id));
  let seen = new Set(seenIds.filter(id => allIds.has(id)));
  let queue = balancedOrder(bank.filter(p => !seen.has(p.id)), rng);
  return {
    next(n = 7) {
      const out = [];
      while (out.length < n && bank.length) {
        if (!queue.length) {
          seen = new Set();
          const just = new Set(out.map(p => p.id));
          queue = balancedOrder(bank.filter(p => !just.has(p.id)), rng);
          if (!queue.length) break;
        }
        // skip prompts from a family already in this dive (try a few, then accept)
        const clash = q => out.some(o => (o.family || o.id) === (q.family || q.id))
          || (q.family && out.filter(o => o.family).length >= MAX_TWISTS);
        // one prompt per category; a category already in this dive only comes back as a general prompt
        const repeat = q => out.some(o => categoryOf(o) === categoryOf(q));
        let idx = queue.findIndex(q => !clash(q) && !repeat(q));
        if (idx < 0) idx = queue.findIndex(q => !clash(q) && isGeneral(q));
        if (idx < 0) {
          const general = shuffle(bank, rng).find(q => !clash(q) && (!repeat(q) || isGeneral(q)));
          if (general) { out.push(general); continue; }
          idx = queue.findIndex(q => !clash(q));
        }
        if (idx < 0) {
          // only same-family prompts left this cycle: borrow any other prompt instead
          const spare = shuffle(bank, rng).find(q => !clash(q));
          if (spare) { out.push(spare); continue; }
        }
        const [p] = queue.splice(Math.max(0, idx), 1);
        seen.add(p.id);
        out.push(p);
      }
      return out;
    },
    seen() { return [...seen]; },
  };
}

export function validateBank(prompts) {
  const errs = [];
  const ids = new Set();
  for (const p of prompts) {
    const id = p.id || '(no id)';
    if (ids.has(id)) errs.push(`duplicate prompt id: ${id}`);
    ids.add(id);
    if (!p.text) errs.push(`${id}: missing text`);
    if (!isValidWhen(p.when)) errs.push(`${id}: missing or unknown timeline "${p.when}" (use all-time, current, timeless, since YYYY, before YYYY, YYYY-YYYY or YYYY or YYYY)`);
    const answers = p.answers || [];
    const isVariant = !!p.family;
    if (!isVariant && answers.length < 20) errs.push(`${id}: only ${answers.length} answers (need 20+)`);
    if (isVariant && answers.length < MIN_VARIANT_ANSWERS) errs.push(`${id}: only ${answers.length} answers`);
    const keyOwner = new Map();
    const used = new Set();
    for (const a of answers) {
      if (!TIER_IDS.has(a.tier)) errs.push(`${id}: unknown tier "${a.tier}" on ${a.name}`);
      used.add(a.tier);
      for (const k of [a.name, ...(a.aliases || [])].map(normalize)) {
        if (!k) { errs.push(`${id}: empty name/alias on ${a.name}`); continue; }
        const owner = keyOwner.get(k);
        if (owner && owner !== a) errs.push(`${id}: "${k}" used by both ${owner.name} and ${a.name}`);
        keyOwner.set(k, a);
      }
    }
    for (const r of (p.reject || []).map(normalize)) {
      if (keyOwner.has(r)) errs.push(`${id}: answer also in reject list: ${r}`);
    }
    if (!isVariant) for (const t of ['alex', 'meelad', 'gelo']) {
      if (answers.length && !used.has(t)) errs.push(`${id}: missing tier ${t}`);
    }
  }
  return errs;
}

// The prompts of a saved dive, in order; null if any no longer exist in the bank.
export function promptsFor(bank, ids) {
  const byId = new Map(bank.map(p => [p.id, p]));
  const out = ids.map(id => byId.get(id));
  return out.every(Boolean) ? out : null;
}

// Categories for Unlimited: every genre in the bank with its prompt count, by name.
export function genresOf(bank) {
  const m = new Map();
  for (const p of bank) {
    const g = m.get(p.genre) || { id: p.genre, name: p.genreName || p.genre, count: 0 };
    g.count++;
    m.set(p.genre, g);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Only prompts from the chosen genres. No choice (or none that still exist) means all.
export function filterByGenres(bank, genres) {
  const want = new Set(genres || []);
  const out = bank.filter(p => want.has(p.genre));
  return out.length ? out : bank;
}
