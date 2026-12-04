// Scoring tiers, highest first. 1 point = 10 meters.
export const TIERS = [
  { id: 'gelo', label: 'One in a Gelo', points: 100, meters: 1000, place: 'Taylor Library' },
  { id: 'ryan', label: 'Ryan', points: 85, meters: 850, place: 'Weldon Library' },
  { id: 'niall', label: 'Niall', points: 60, meters: 600, place: 'Amit Chakma Engineering Building' },
  { id: 'meelad', label: 'Meelad', points: 30, meters: 300, place: 'UCC' },
  { id: 'triston', label: 'Triston', subtitle: 'Too Clever', points: 15, meters: 150, place: 'Middlesex College' },
  { id: 'alex', label: 'Alex', points: 10, meters: 100, place: 'Alumni Hall' },
];

export const MISS = { id: 'miss', label: 'Miss', points: 0, meters: 0, place: 'Richmond Gates' };

const byId = new Map(TIERS.map(t => [t.id, t]));
export function tierById(id) {
  return byId.get(id) || (id === 'miss' ? MISS : undefined);
}

// Tiers for n answers sorted most famous first: the single rarest answer is One in a Gelo,
// and the rest spread from Alex (the obvious picks) to Ryan (deep cuts).
const CUTS = [['alex', 0.15], ['meelad', 0.35], ['niall', 0.6], ['ryan', Infinity]];
export function rankTiers(n) {
  if (n <= 0) return [];
  if (n === 1) return ['gelo'];
  const m = n - 1;
  const out = [];
  for (let i = 0; i < m; i++) out.push(CUTS.find(([, c]) => Math.sqrt(i / m) < c)[0]);
  // a few obvious picks even on short lists
  for (let i = 0; i < (m >= 30 ? 3 : m >= 10 ? 2 : 1); i++) out[i] = 'alex';
  // small lists still get every tier, in order
  const order = ['alex', 'meelad', 'niall', 'ryan'];
  for (let k = 1; k < order.length && k < m; k++) {
    if (!out.includes(order[k])) {
      const from = out.findIndex(t => order.indexOf(t) > k);
      const at = from === -1 ? m - 1 : Math.max(k, from - 1);
      out[at] = order[k];
    }
  }
  out.push('gelo');
  return out;
}

// Re-rank a prompt's answers: most famous first (by their current tier, keeping list order within
// a tier), then fresh tiers from rankTiers. Triston's clever picks keep their own tier.
const RANK_OF = { alex: 0, meelad: 1, niall: 2, ryan: 3, gelo: 4 };
export function retier(answers) {
  const main = answers.map((a, i) => [a, i]).filter(([a]) => a.tier !== 'triston')
    .sort(([a, i], [b, j]) => (RANK_OF[a.tier] ?? 4) - (RANK_OF[b.tier] ?? 4) || i - j);
  const t = rankTiers(main.length);
  return [...main.map(([a], k) => (a.tier === t[k] ? a : { ...a, tier: t[k] })), ...answers.filter(a => a.tier === 'triston')];
}

// What one result is worth. A hint halves it.
export function resultScore(r) {
  const t = tierById(r?.tierId) || MISS;
  const f = r?.hint ? 0.5 : 1;
  return { points: Math.round(t.points * f), meters: Math.round(t.meters * f) };
}
