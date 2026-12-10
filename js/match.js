import { normalize, variants } from './normalize.js';
import { tierById, MISS } from './tiers.js';

// Optimal string alignment (restricted Damerau-Levenshtein) distance.
export function damerauLevenshtein(a, b) {
  const n = a.length, m = b.length;
  if (!n) return m;
  if (!m) return n;
  const d = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[n][m];
}

// Spelling fixes allowed for a typed key of this length. Under 4 letters it must be exact.
export function maxEdits(len) {
  if (len <= 3) return 0;
  if (len <= 8) return 1;
  return 2;
}

// Removes the prompt's generic words ("desert", "lake", "isle of") as whole words.
export function makeStripper(generic = []) {
  const phrases = generic.map(normalize).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!phrases.length) return s => s;
  const esc = phrases.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(^| )(${esc.join('|')})(?= |$)`, 'g');
  return s => s.replace(re, ' ').replace(/\s+/g, ' ').trim();
}

// Name suffixes are optional on both sides: "Neymar Jr" finds Neymar, "Larry Nance" finds Larry Nance Jr.
const SUFFIX = /^(jr|sr|ii|iii|iv)$/;
export function dropSuffix(s) {
  const w = s.split(' ');
  while (w.length > 1 && SUFFIX.test(w[w.length - 1])) w.pop();
  return w.join(' ');
}

// Surname particles, so "van dijk", "de bruyne" and "debruyne" all work.
const PARTICLES = new Set(['van', 'von', 'de', 'da', 'di', 'del', 'della', 'der', 'den', 'dos', 'das', 'du', 'la', 'le', 'st', 'ten', 'ter', 'al', 'el', 'bin', 'ibn']);
function surnameForms(key) {
  const words = dropSuffix(key).split(' ');
  if (words.length < 2) return [];
  const out = new Set([words[words.length - 1]]);
  const i = words.findIndex((w, k) => k >= 1 && k < words.length - 1 && PARTICLES.has(w));
  if (i >= 1) {
    const rest = words.slice(i);
    out.add(rest.join(' '));
    out.add(rest.join(''));
  }
  return [...out].filter(s => s.length >= 2);
}

// Adds extra keys for answers, skipping any key that two answers would share.
function addUnique(keys, extra) {
  const owner = new Map();
  for (const [k, a] of extra) {
    if (!k || keys.has(k)) continue;
    owner.set(k, owner.has(k) && owner.get(k) !== a ? null : a);
  }
  for (const [k, a] of owner) if (a) keys.set(k, a);
}

export function buildMatcher(prompt) {
  const strip = makeStripper(prompt.generic);
  const keys = new Map(); // normalized key -> answer
  const nameKeys = []; // each answer's own normalized name, worked out once
  for (const a of prompt.answers) {
    const ks = [a.name, ...(a.aliases || [])].map(normalize);
    nameKeys.push(ks[0]);
    for (const k of ks) {
      if (k && !keys.has(k)) keys.set(k, a);
    }
  }
  // Stripped forms ("atacama desert" -> "atacama") and suffix-free forms ("larry nance jr" -> "larry nance").
  const base = [...keys];
  addUnique(keys, base.map(([k, a]) => [strip(k), a]).filter(([s], i) => s !== base[i][0]));
  addUnique(keys, base.map(([k, a]) => [dropSuffix(k), a]).filter(([s], i) => s !== base[i][0]));
  const reject = new Set((prompt.reject || []).map(normalize));
  // For lists of people, a surname alone counts when only one answer has it ("lin" -> Jeremy Lin).
  // A surname or first name shared by several answers only suggests the clearly most famous one
  // ("virgil" -> Did you mean Virgil van Dijk?), and nothing when two equally famous answers share it.
  const surnames = new Map();
  const partial = new Map();
  if (prompt.surnames) {
    // per name: how many answers have it, the best known of them, and whether that is a tie
    const owners = new Map();
    const firsts = new Map();
    const note = (map, k, a) => {
      const e = map.get(k);
      if (!e) { map.set(k, { last: a, count: 1, top: a, tie: false }); return; }
      if (e.last === a) return; // one answer's keys are added together
      e.last = a; e.count++;
      const d = fame(a) - fame(e.top);
      if (d < 0) { e.top = a; e.tie = false; } else if (d === 0) e.tie = true;
    };
    prompt.answers.forEach((a, i) => {
      for (const s of surnameForms(nameKeys[i])) if (!keys.has(s)) note(owners, s, a);
      const words = dropSuffix(nameKeys[i]).split(' ');
      if (words.length >= 2 && words[0].length >= 3 && !keys.has(words[0])) note(firsts, words[0], a);
    });
    for (const [w, e] of owners) if (e.count === 1) surnames.set(w, e.top);
    const best = new Map();
    const consider = (w, e) => {
      if (surnames.has(w)) return;
      const prev = best.get(w);
      // the same word can be a first name for some answers and a surname for others: keep the better known
      if (!prev) best.set(w, { top: e.top, tie: e.tie });
      else if (e.top !== prev.top) {
        const d = fame(e.top) - fame(prev.top);
        if (d < 0) best.set(w, { top: e.top, tie: e.tie });
        else if (d === 0) prev.tie = true;
      }
    };
    for (const [w, e] of owners) if (e.count > 1) consider(w, e);
    for (const [w, e] of firsts) consider(w, e);
    for (const [w, e] of best) if (!e.tie) partial.set(w, e.top);
  }
  // Plural forms help with things ("ivory coasts"), never with people's names.
  return { prompt, keys, reject, strip, surnames, partial, plurals: !prompt.surnames };
}

// How well known an answer is: Alex answers are the obvious picks, One in a Gelo the deepest cut.
const FAME = { alex: 0, meelad: 1, niall: 2, ryan: 3, gelo: 4, triston: 5 };
const fame = a => FAME[a.tier] ?? 9;
// The one answer strictly better known than every other, or null when the top is a tie.
function mostFamous(list) {
  const uniq = [...new Set(list)].sort((x, y) => fame(x) - fame(y));
  if (uniq.length <= 1) return uniq[0] || null;
  return fame(uniq[0]) < fame(uniq[1]) ? uniq[0] : null;
}

function hit(answer, key) {
  return {
    accepted: true,
    answer,
    tier: tierById(answer.tier),
    corrected: key !== normalize(answer.name),
  };
}

// The forms of what was typed that are checked as-is: with and without generic words and name suffixes.
function inputForms(matcher, raw) {
  const out = [];
  for (const s of [raw, matcher.strip(raw)]) {
    if (!s) continue;
    out.push(s);
    const d = dropSuffix(s);
    if (d !== s) out.push(d);
  }
  return [...new Set(out)];
}

// One rule for every prompt: a correctly spelled name, alias or unique surname is accepted;
// a spelling mistake is never accepted outright, it comes back as a suggestion (fuzzy) to confirm.
export function matchAnswer(matcher, input) {
  const miss = { accepted: false, tier: MISS, corrected: false };
  const raw = normalize(input);
  if (!raw) return miss;
  if (matcher.reject.has(raw)) return miss;
  const forms = inputForms(matcher, raw);
  if (!forms.length) return miss;
  for (const f of forms) if (matcher.keys.has(f)) return hit(matcher.keys.get(f), f);
  for (const f of forms) if (matcher.surnames?.has(f)) return { ...hit(matcher.surnames.get(f), f), corrected: true };
  if (matcher.plurals !== false) {
    for (const f of forms) {
      for (const v of variants(f)) {
        if (matcher.reject.has(v)) return miss;
        if (matcher.keys.has(v)) return { ...hit(matcher.keys.get(v), v), corrected: true };
      }
    }
  }
  // A shared surname or a first name: suggest the clearly most famous answer with it.
  for (const f of forms) if (matcher.partial?.has(f)) return { ...hit(matcher.partial.get(f), f), corrected: true, fuzzy: true };
  // Spelling fix: the closest name, alias or unique surname. If several answers are equally close,
  // suggest the clearly most famous of them, and nothing if that is a tie too.
  const n = forms[forms.length - 1];
  const limit = maxEdits(n.replace(/ /g, '').length);
  if (!limit) return miss;
  let best = Infinity;
  let winners = new Set();
  const consider = (k, a) => {
    if (Math.abs(k.length - n.length) > limit) return;
    const d = damerauLevenshtein(n, k);
    if (d > limit || d > best) return;
    if (d < best) { best = d; winners = new Set([a]); } else winners.add(a);
  };
  for (const [k, a] of matcher.keys) consider(k, a);
  for (const [k, a] of matcher.surnames || []) consider(k, a);
  // A reject entry at least as close as the best answer means it's ambiguous.
  for (const r of matcher.reject) {
    if (Math.abs(r.length - n.length) <= limit && damerauLevenshtein(n, r) <= best) return miss;
  }
  const pick = mostFamous([...winners]);
  if (!pick) return miss;
  return { ...hit(pick, null), corrected: true, fuzzy: true };
}
