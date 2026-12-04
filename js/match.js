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

export function maxEdits(len) {
  if (len <= 4) return 0;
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

export function buildMatcher(prompt) {
  const strip = makeStripper(prompt.generic);
  const keys = new Map(); // normalized key -> answer
  for (const a of prompt.answers) {
    for (const k of [a.name, ...(a.aliases || [])].map(normalize)) {
      if (k && !keys.has(k)) keys.set(k, a);
    }
  }
  // Stripped forms ("atacama desert" -> "atacama"), skipped when two answers collide.
  const stripped = new Map();
  const clash = new Set();
  for (const [k, a] of keys) {
    const s = strip(k);
    if (!s || s === k || keys.has(s)) continue;
    if (stripped.has(s) && stripped.get(s) !== a) clash.add(s);
    stripped.set(s, a);
  }
  for (const [s, a] of stripped) if (!clash.has(s)) keys.set(s, a);
  const reject = new Set((prompt.reject || []).map(normalize));
  // For lists of people, a surname alone counts when only one answer has it ("lin" -> Jeremy Lin).
  const surnames = new Map();
  if (prompt.surnames) {
    const owners = new Map();
    for (const a of prompt.answers) {
      const words = normalize(a.name).split(' ').filter(w => !/^(jr|sr|ii|iii|iv)$/.test(w));
      if (words.length < 2) continue;
      const last = words[words.length - 1];
      if (last.length < 2 || keys.has(last)) continue;
      owners.set(last, owners.has(last) && owners.get(last) !== a ? null : a);
    }
    for (const [w, a] of owners) if (a) surnames.set(w, a);
  }
  return { prompt, keys, reject, strip, surnames };
}

function hit(answer, key) {
  return {
    accepted: true,
    answer,
    tier: tierById(answer.tier),
    corrected: key !== normalize(answer.name),
  };
}

export function matchAnswer(matcher, input) {
  const miss = { accepted: false, tier: MISS, corrected: false };
  const raw = normalize(input);
  if (!raw) return miss;
  if (matcher.reject.has(raw)) return miss;
  if (matcher.keys.has(raw)) return hit(matcher.keys.get(raw), raw);
  const n = matcher.strip(raw);
  if (!n) return miss;
  if (matcher.keys.has(n)) return hit(matcher.keys.get(n), n);
  for (const v of variants(n)) {
    if (matcher.reject.has(v)) return miss;
    if (matcher.keys.has(v)) return { ...hit(matcher.keys.get(v), v), corrected: true };
  }
  if (matcher.surnames?.has(n)) return { ...hit(matcher.surnames.get(n), n), corrected: true, fuzzy: true };
  const limit = maxEdits(n.length);
  if (!limit) return miss;
  let best = Infinity;
  let winners = new Set();
  for (const [k, a] of matcher.keys) {
    if (Math.abs(k.length - n.length) > limit) continue;
    const d = damerauLevenshtein(n, k);
    if (d > limit) continue;
    if (d < best) { best = d; winners = new Set([a]); }
    else if (d === best) winners.add(a);
  }
  // A reject entry at least as close as the best answer means it's ambiguous.
  for (const r of matcher.reject) {
    if (Math.abs(r.length - n.length) <= limit && damerauLevenshtein(n, r) <= best) return miss;
  }
  if (winners.size !== 1) return miss;
  return { ...hit([...winners][0], null), corrected: true, fuzzy: true };
}
