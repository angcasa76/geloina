// Builds dist/geloina.html: one self-contained page (JS, CSS and every data file inlined)
// for the Claude-hosted copy, which uses the artifact database for its leaderboard.
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('..', import.meta.url).pathname;
const read = p => readFile(root + p, 'utf8');

// Every data file the page would fetch, keyed by path, so lazily loaded genres work without a
// server. The hosted copy has a size cap, so the biggest chunk files are left out when needed
// (their prompts are dropped from this copy only; the full site keeps them).
const BUDGET = 13 * 1024 * 1024;
const index = JSON.parse(await read('data/index.json'));
const files = { 'data/index.json': index };
const chunks = [];
for (const g of index.genres) {
  if (g.file) files['data/' + g.file] = JSON.parse(await read('data/' + g.file));
  else if (g.manifest) {
    const m = JSON.parse(await read('data/' + g.manifest));
    files['data/' + g.manifest] = m;
    for (const c of new Set(m.prompts.map(p => p.chunk))) {
      const text = await read('data/' + c);
      chunks.push({ path: 'data/' + c, text, genre: g.id });
    }
  }
}
let used = JSON.stringify(files).length;
const kept = new Set();
for (const c of [...chunks].sort((a, b) => a.text.length - b.text.length)) {
  if (used + c.text.length > BUDGET) continue;
  used += c.text.length;
  kept.add(c.path);
  files[c.path] = JSON.parse(c.text);
}
let promptCount = 0;
index.genres = index.genres.filter(g => {
  if (!g.manifest) { promptCount += files['data/' + g.file].length; return true; }
  const m = files['data/' + g.manifest];
  m.prompts = m.prompts.filter(p => kept.has('data/' + p.chunk));
  promptCount += m.prompts.length;
  if (!m.prompts.length) delete files['data/' + g.manifest];
  return m.prompts.length > 0;
});
const left = chunks.filter(c => !kept.has(c.path)).length;
if (left) console.log(`left out ${left} large chunk files to stay under the size cap`);

const js = await build({
  entryPoints: [root + 'js/main.js'],
  bundle: true, format: 'iife', minify: true, write: false, target: 'es2020',
  plugins: [{
    name: 'no-firestore',
    setup(b) {
      b.onResolve({ filter: /leaderboard\/firestore\.js$/ }, () => ({ path: 'firestore-stub', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export async function createFirestoreDriver() { return null; }' }));
    },
  }],
});
const css = await read('css/styles.css');
const filesJson = JSON.stringify(files).replace(/</g, '\\u003c');

let html = await read('index.html');
html = html
  .replace(/<link rel="stylesheet" href="css\/styles.css">/,
    () => `<style>\n${css}\n</style>`)
  .replace('<script type="module" src="js/main.js"></script>',
    () => `<script>window.__FILES__=${filesJson};window.__GELOINA_LB__="artifact";</script>\n<script>${js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script>`);

if (html.includes('src="js/') || html.includes('href="css/') || html.includes('gstatic.com/firebasejs')) throw new Error('external asset left in output');
await mkdir(root + 'dist', { recursive: true });
await writeFile(root + 'dist/geloina.html', html);
console.log(`dist/geloina.html: ${(html.length / 1024).toFixed(0)} KiB, ${promptCount} prompts`);
