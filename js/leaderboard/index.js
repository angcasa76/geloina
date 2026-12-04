// Leaderboard adapter. A driver stores rows; this module validates and sorts.
// Driver interface (all async):
//   addScore(date, {nickname, points, timeMs, createdAt, pid?})
//   listScores(date) -> rows
//   getRecord() -> {nickname, points} | null
//   putRecordIfHigher({nickname, points, createdAt}) -> boolean
export const MAX_POINTS = 700;
export const MAX_TIME_MS = 7 * 25000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PID_RE = /^[A-HJKMNP-Z2-9]{6}$/;

export function cleanNickname(s) {
  if (typeof s !== 'string') return null;
  const t = s.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return [...t].slice(0, 16).join('');
}

function validPoints(p) {
  return Number.isInteger(p) && p >= 0 && p <= MAX_POINTS;
}

export function sortBoard(rows) {
  return [...rows].sort((a, b) => b.points - a.points || a.timeMs - b.timeMs);
}

export function createLeaderboard(driver) {
  if (!driver) {
    return {
      available: false,
      async submitDaily() { return { ok: false }; },
      async getDaily() { return []; },
      async getGlobalBest() { return null; },
      async submitUnlimitedBest() { return { isRecord: false }; },
    };
  }
  return {
    available: true,
    async submitDaily({ date, nickname, points, timeMs, pid = null }) {
      const name = cleanNickname(nickname);
      if (!name) throw new Error('Nickname required');
      if (!DATE_RE.test(date)) throw new Error('Bad date');
      if (!validPoints(points)) throw new Error('Bad points');
      const t = Math.round(Number(timeMs));
      if (!(t >= 0 && t <= MAX_TIME_MS)) throw new Error('Bad time');
      const row = { nickname: name, points, timeMs: t, createdAt: Date.now() };
      if (PID_RE.test(pid || '')) row.pid = pid;
      await driver.addScore(date, row);
      return { ok: true };
    },
    async getDaily(date, limit = 50) {
      const rows = (await driver.listScores(date))
        .filter(r => r && typeof r.nickname === 'string' && validPoints(r.points))
        .map(r => ({ nickname: cleanNickname(r.nickname) || '?', points: r.points, timeMs: Number(r.timeMs) || 0, ...(PID_RE.test(r.pid || '') ? { pid: r.pid } : {}) }));
      return sortBoard(rows).slice(0, limit);
    },
    async getGlobalBest() {
      const r = await driver.getRecord();
      if (!r || !validPoints(r.points) || typeof r.nickname !== 'string') return null;
      return { nickname: cleanNickname(r.nickname) || '?', points: r.points };
    },
    async submitUnlimitedBest({ nickname, points }) {
      const name = cleanNickname(nickname);
      if (!name || !validPoints(points)) return { isRecord: false };
      const isRecord = await driver.putRecordIfHigher({ nickname: name, points, createdAt: Date.now() });
      return { isRecord: !!isRecord };
    },
  };
}
