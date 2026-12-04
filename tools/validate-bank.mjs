// Checks every genre file listed in data/index.json.
// Usage: node tools/validate-bank.mjs [path/to/index.json]
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { validateBank, expandVariants } from '../js/bank.js';
import { unpackPrompt } from '../js/pack.js';

const indexPath = process.argv[2] || 'data/index.json';
const index = JSON.parse(await readFile(indexPath, 'utf8'));
const all = [];
let failed = false;
const seenIds = new Map();
const root = dirname(indexPath);
const readJson = async f => JSON.parse(await readFile(join(root, f), 'utf8'));
for (const g of index.genres) {
  let prompts;
  if (g.manifest) {
    const m = await readJson(g.manifest);
    const chunks = [...new Set(m.prompts.map(e => e.chunk))];
    prompts = (await Promise.all(chunks.map(readJson))).flat().map(unpackPrompt);
    if (prompts.length !== m.prompts.length) console.log(`${g.manifest}: manifest lists ${m.prompts.length} prompts, chunks have ${prompts.length}`);
  } else prompts = await readJson(g.file);
  const errs = validateBank(prompts);
  for (const p of prompts) {
    if (seenIds.has(p.id)) errs.push(`duplicate prompt id across files: ${p.id} (also in ${seenIds.get(p.id)})`);
    seenIds.set(p.id, g.file || g.manifest);
  }
  if (errs.length) {
    failed = true;
    console.log(`\n${g.file || g.manifest}:`);
    for (const e of errs) console.log('  - ' + e);
  }
  all.push(...prompts.map(p => ({ ...p, genre: g.id })));
}
const variants = expandVariants(all).filter(p => p.family);
const verrs = validateBank(variants);
if (verrs.length) { failed = true; console.log('\nletter variants:'); for (const e of verrs.slice(0, 30)) console.log('  - ' + e); }
const answers = all.reduce((n, p) => n + p.answers.length, 0);
if (failed) {
  console.log('\nFAILED');
  process.exit(1);
}
console.log(`OK: ${index.genres.length} genres, ${all.length} prompts (+${variants.length} letter variants = ${all.length + variants.length}), ${answers} answers`);
