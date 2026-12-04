// Friends for the leaderboard: each player has a 6-character friend code stored on this
// device and sent with Daily scores; adding a friend's code filters the board to friends.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
const PID_RE = new RegExp(`^[${ALPHABET}]{6}$`);

export function makePid(rng = Math.random) {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[Math.floor(rng() * ALPHABET.length) % ALPHABET.length];
  return s;
}

export function cleanPid(text) {
  const s = String(text || '').toUpperCase().replace(/[\s-]/g, '');
  return PID_RE.test(s) ? s : null;
}

const cleanName = s => [...String(s || '').replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 16).join('');

export function addFriend(list, pid, name, myPid) {
  const p = cleanPid(pid);
  if (!p || p === myPid) return list;
  const rest = list.filter(f => f.pid !== p);
  return [...rest, { pid: p, name: cleanName(name) || p }].slice(-100);
}

export const removeFriend = (list, pid) => list.filter(f => f.pid !== pid);

export function friendsBoard(rows, friends, myPid) {
  const want = new Set([...friends.map(f => f.pid), myPid]);
  return rows.filter(r => r.pid && want.has(r.pid));
}
