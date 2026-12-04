// Small Wikidata SPARQL client with an on-disk cache (re-runs are instant) and gentle concurrency.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'GeloinaPromptGenerator/1.0 (fan trivia game; contact via GitHub)';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function createWikidata(cacheDir, { concurrency = 3, log = false } = {}) {
  let active = 0;
  const waiting = [];
  const slot = async () => {
    while (active >= concurrency) await new Promise(r => waiting.push(r));
    active++;
  };
  const release = () => { active--; waiting.shift()?.(); };

  return async function sparql(query, { tries = 3 } = {}) {
    await mkdir(cacheDir, { recursive: true });
    const key = createHash('sha1').update(query).digest('hex');
    const path = `${cacheDir}/${key}.json`;
    try { return JSON.parse(await readFile(path, 'utf8')); } catch {}
    await slot();
    try {
      for (let i = 0; i < tries; i++) {
        try {
          const res = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
            body: 'query=' + encodeURIComponent(query),
            signal: AbortSignal.timeout(90_000),
          });
          if (res.ok) {
            const rows = (await res.json()).results.bindings.map(b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
            await writeFile(path, JSON.stringify(rows));
            return rows;
          }
          if (res.status === 429) { await sleep(1000 * (+res.headers.get('retry-after') || 30)); continue; }
          if (res.status < 500) throw new Error(`Wikidata ${res.status}: ${(await res.text()).slice(0, 200)}`);
        } catch (e) {
          if (i === tries - 1) throw e;
        }
        await sleep(4000 * (i + 1));
      }
      throw new Error('Wikidata kept failing');
    } finally { release(); }
  };
}

export const qid = uri => (uri || '').split('/').pop();
