// Head-to-head challenges: a short code (or link) carrying the 7 prompt ids, the
// challenger's nickname and route. A friend plays the same prompts and compares.
import { resultScore } from './tiers.js';

const LETTER = { gelo: 'g', ryan: 'r', niall: 'n', meelad: 'm', triston: 't', alex: 'a', miss: 'x' };
const TIER = Object.fromEntries(Object.entries(LETTER).map(([k, v]) => [v, k]));

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code) {
  const bin = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

const cleanName = s => [...String(s || '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('') || 'A friend';

// { ids, name, results: [{ tierId, hint }], hard } -> code safe for links and messages.
export function encodeChallenge({ ids, name, results, hard = false }) {
  const r = results.map(x => (LETTER[x.tierId] || 'x') + (x.hint ? '*' : '')).join('');
  return toBase64Url(JSON.stringify({ v: 1, i: ids, n: cleanName(name), r, h: hard ? 1 : 0 }));
}

// Accepts a bare code, a link with ?c=CODE, or a message containing either. Null if it isn't one.
export function decodeChallenge(text) {
  const s = String(text || '');
  const fromLink = /[?&#]c=([A-Za-z0-9_-]+)/.exec(s)?.[1];
  const candidates = fromLink ? [fromLink] : (s.match(/[A-Za-z0-9_-]{20,}/g) || []);
  for (const code of candidates) {
    try {
      const o = JSON.parse(fromBase64Url(code));
      if (o?.v !== 1 || !Array.isArray(o.i) || o.i.length !== 7 || !o.i.every(id => typeof id === 'string')) continue;
      const results = [...String(o.r || '').matchAll(/([grnmtax])(\*?)/g)].map(m => ({ tierId: TIER[m[1]], hint: !!m[2] }));
      if (results.length !== 7) continue;
      return { ids: o.i, name: cleanName(o.n), results, hard: !!o.h, code };
    } catch { /* not a code */ }
  }
  return null;
}

// Round by round and in total: who drove farther.
export function compareChallenge(mine, theirs) {
  const pick = (a, b) => (a > b ? 'me' : a < b ? 'them' : 'tie');
  const rounds = theirs.map((t, i) => {
    const me = resultScore(mine[i] || { tierId: 'miss' }).meters, them = resultScore(t).meters;
    return { me, them, winner: pick(me, them) };
  });
  const me = rounds.reduce((n, r) => n + r.me, 0), them = rounds.reduce((n, r) => n + r.them, 0);
  return { me, them, winner: pick(me, them), rounds };
}
