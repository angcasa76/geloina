// Shared helpers for building big answer lists from data.
import { writeFile, readFile, mkdir, rm } from 'node:fs/promises';
import { normalize } from '../../js/normalize.js';
import { variantKeys } from '../../js/bank.js';
import { rankTiers, retier } from '../../js/tiers.js';
import { packPrompt } from '../../js/pack.js';

const ORDER = ['alex', 'meelad', 'niall', 'ryan', 'gelo'];
export { rankTiers };

const SUFFIX = /,?\s+(jr\.?|sr\.?|ii|iii|iv)$/i;
// Other spellings people type for a name: without Jr./Sr./II/III.
export function nameAliases(name) {
  const bare = name.replace(SUFFIX, '').trim();
  return bare !== name ? [bare] : [];
}

// Merge answers that share a name; a key (name or alias) belongs to the first, most famous, owner.
export function mergeAnswers(answers) {
  const rank = t => ORDER.indexOf(t) < 0 ? 99 : ORDER.indexOf(t);
  const sorted = [...answers].sort((a, b) => rank(a.tier) - rank(b.tier));
  const byName = new Map();
  const owner = new Map();
  const out = [];
  for (const a of sorted) {
    const key = normalize(a.name);
    let cur = byName.get(key);
    if (!cur) {
      if (owner.has(key)) continue; // someone more famous already answers to this name
      cur = { name: a.name, tier: a.tier };
      byName.set(key, cur);
      owner.set(key, cur);
      out.push(cur);
    }
    for (const al of a.aliases || []) {
      const k = normalize(al);
      if (!k || owner.has(k)) continue;
      owner.set(k, cur);
      (cur.aliases ||= []).push(al);
    }
  }
  return out;
}

// Writes a lazily loaded genre: a manifest (ids, text, timeline, variant keys) plus chunk files
// of about chunkBytes each, then registers it in data/index.json.
export async function writeLazyGenre(root, { id, name, prompts, chunkBytes = 400_000 }) {
  // tiers always follow the final order (merging duplicate names can drop the last answer)
  prompts = prompts.map(p => ({ ...p, answers: retier(p.answers) }));
  const dir = `genres/${id}`;
  await rm(`${root}/data/${dir}`, { recursive: true, force: true });
  await mkdir(`${root}/data/${dir}`, { recursive: true });
  const manifest = { prompts: [] };
  let part = [], size = 0, n = 0;
  const flush = async () => {
    if (!part.length) return;
    const chunk = `${dir}/${n++}.json`;
    await writeFile(`${root}/data/${chunk}`, JSON.stringify(part.map(packPrompt)));
    for (const p of part) manifest.prompts.push({ id: p.id, text: p.text, when: p.when, chunk, variants: variantKeys(p) });
    part = []; size = 0;
  };
  for (const p of prompts) {
    const s = JSON.stringify(p).length;
    if (part.length && size + s > chunkBytes) await flush();
    part.push(p); size += s;
  }
  await flush();
  const file = `genres/${id}.manifest.json`;
  await writeFile(`${root}/data/${file}`, JSON.stringify(manifest));
  const index = JSON.parse(await readFile(`${root}/data/index.json`, 'utf8'));
  index.genres = index.genres.filter(g => g.id !== id);
  index.genres.push({ id, name, manifest: file });
  await writeFile(`${root}/data/index.json`, JSON.stringify(index, null, 2));
  return { file, chunks: n };
}

// Minimal CSV parser (quotes, escaped quotes, commas and newlines inside quotes).
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
