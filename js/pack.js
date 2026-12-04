// Compact storage for big answer lists: each answer is [name, tier letter, ...aliases].
const CODE = { alex: 'a', meelad: 'm', niall: 'n', ryan: 'r', gelo: 'g', triston: 't' };
const TIER = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k]));

export function packPrompt(p) {
  const { answers, ...rest } = p;
  return { ...rest, A: answers.map(a => [a.name, CODE[a.tier] || a.tier, ...(a.aliases || [])]) };
}

export function unpackPrompt(p) {
  if (!p.A) return p;
  const { A, ...rest } = p;
  return { ...rest, answers: A.map(([name, t, ...aliases]) => (aliases.length ? { name, tier: TIER[t] || t, aliases } : { name, tier: TIER[t] || t })) };
}
