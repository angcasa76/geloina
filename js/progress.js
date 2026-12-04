// The player's long-term progress, kept on this device: Daily streak, lifetime distance,
// tier counts and badges.
// Pure functions over a plain object so the rules are easy to test; main.js stores it.
import { tierById, resultScore } from './tiers.js';
import { newAchievements } from './achievements.js';

export const emptyProgress = () => ({
  v: 2, streak: 0, bestStreak: 0, lastDaily: null, meters: 0, dives: 0,
  dailies: 0, gelos: 0, tiers: {}, bestDive: 0, cleanDives: 0, hardCleanDives: 0, maxGelos: 0, achievements: {},
});

// 'YYYY-MM-DD' plus or minus whole days.
export function shiftDate(date, days) {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// The streak still counts today if the last Daily was today or yesterday.
export function currentStreak(p, today) {
  if (!p.lastDaily) return 0;
  return p.lastDaily === today || p.lastDaily === shiftDate(today, -1) ? p.streak : 0;
}

function addDaily(p, date) {
  if (p.lastDaily === date) return p;
  const streak = p.lastDaily && shiftDate(p.lastDaily, 1) === date ? p.streak + 1 : 1;
  return { ...p, streak, bestStreak: Math.max(p.bestStreak, streak), lastDaily: date };
}

// Per-dive counters: tiers reached, best dive, clean dives.
function addStats(p, results, hard = false) {
  const tiers = { ...p.tiers };
  let meters = 0, gelos = 0, misses = 0;
  for (const r of results) {
    const t = tierById(r.tierId);
    meters += resultScore(r).meters;
    if (!t || t.id === 'miss') { misses++; continue; }
    tiers[t.id] = (tiers[t.id] || 0) + 1;
    if (t.id === 'gelo') gelos++;
  }
  return {
    ...p, tiers, gelos: p.gelos + gelos, maxGelos: Math.max(p.maxGelos, gelos), bestDive: Math.max(p.bestDive, meters),
    cleanDives: p.cleanDives + (results.length && !misses ? 1 : 0),
    hardCleanDives: (p.hardCleanDives || 0) + (hard && results.length && !misses ? 1 : 0),
  };
}

function award(p, date) {
  const ids = newAchievements(p);
  if (!ids.length) return { p, ids };
  const achievements = { ...p.achievements };
  for (const id of ids) achievements[id] = date;
  return { p: { ...p, achievements }, ids };
}

// Record a finished dive. Returns the new progress and what changed (for celebrations).
export function recordDive(progress, dive, now = new Date()) {
  let p = migrateProgress(progress);
  const before = p.streak;
  const meters = dive.results.reduce((n, r) => n + resultScore(r).meters, 0);
  p = addStats({ ...p, meters: p.meters + meters, dives: p.dives + 1 }, dive.results, !!dive.hard);
  if (dive.mode === 'daily' && dive.date) {
    if (p.lastDaily !== dive.date) p = { ...p, dailies: p.dailies + 1 };
    p = addDaily(p, dive.date);
  }
  const { p: done, ids } = award(p, dive.date || now.toISOString().slice(0, 10));
  return { progress: done, events: { meters, streakUp: done.streak > before || (done.streak === 1 && before !== 1), achievements: ids } };
}

// Bring older saves up to date. `pastDives` (finished dives still on this device) backfill the
// tier counters; badges they earn are given quietly.
export function migrateProgress(old, pastDives = []) {
  if (old?.v >= 2) return { ...emptyProgress(), ...old };
  let p = { ...emptyProgress(), ...(old || {}), v: 2 };
  for (const d of pastDives) {
    p = addStats(p, d.results);
    if (d.mode === 'daily') p = { ...p, dailies: p.dailies + 1 };
  }
  return award(p, 'earlier').p;
}

// Dailies finished before streaks existed: replay their dates in order.
export function rebuildStreak(progress, dates) {
  return [...new Set(dates)].sort().reduce(addDaily, { ...emptyProgress(), ...progress });
}
