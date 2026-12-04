// Normalize player input and answer names into a comparable key.
export function normalize(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\+/g, ' plus ')
    .replace(/#/g, ' sharp ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

// The key plus simple singular/plural forms.
export function variants(n) {
  const out = new Set([n]);
  if (!n) return [];
  if (n.endsWith('ies') && n.length > 4) out.add(n.slice(0, -3) + 'y');
  if (n.endsWith('es') && n.length > 3) out.add(n.slice(0, -2));
  if (n.endsWith('s') && n.length > 2) out.add(n.slice(0, -1));
  if (n.endsWith('y') && n.length > 2) out.add(n.slice(0, -1) + 'ies');
  out.add(n + 's');
  out.add(n + 'es');
  return [...out];
}
