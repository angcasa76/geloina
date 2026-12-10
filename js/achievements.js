// Badges earned from long-term progress. Each tests the progress object (js/progress.js),
// so they can be checked after every dive and backfilled from old saves.
// A few badges unlock a car extra (never a colour: every colour is free).

const has = (n, k) => p => (p[k] || 0) >= n;

export const ACHIEVEMENTS = [
  { id: 'first-dive', name: 'First Drive', desc: 'Finish a dive', test: has(1, 'dives') },
  { id: 'first-gelo', name: 'One in a Gelo', desc: 'Get a One in a Gelo answer', test: has(1, 'gelos') },
  { id: 'too-clever', name: "You're Not Clever", desc: 'Get a Triston answer', test: p => (p.tiers?.triston || 0) >= 1 },
  { id: 'no-miss', name: 'Clean Sweep', desc: 'Finish a dive without a miss', test: has(1, 'cleanDives') },
  { id: 'streak-3', name: 'On a Roll', desc: 'Reach a 3-day Daily streak', test: has(3, 'bestStreak') },
  { id: 'long-haul', name: 'Long Haul', desc: 'Drive 5,000 m in one dive', test: has(5000, 'bestDive') },
  { id: 'dives-10', name: 'Regular', desc: 'Finish 10 dives', test: has(10, 'dives') },
  { id: 'full-tour', name: 'Full Tour', desc: 'Reach every tier at least once', test: p => ['alex', 'triston', 'meelad', 'niall', 'ryan', 'gelo'].every(t => (p.tiers?.[t] || 0) > 0) },
  { id: 'streak-7', name: 'Week Warrior', desc: 'Reach a 7-day Daily streak', test: has(7, 'bestStreak'), reward: { kind: 'extra', value: 'tint:limo', label: 'Limo tint' } },
  { id: 'gelo-10', name: 'Gelo Hunter', desc: 'Get 10 One in a Gelo answers', test: has(10, 'gelos') },
  { id: 'dailies-25', name: 'Daily Devotee', desc: 'Finish 25 Dailies', test: has(25, 'dailies'), reward: { kind: 'extra', value: 'stripe:true', label: 'Racing stripe' } },
  { id: 'hard-clean', name: 'Nerves of Steel', desc: 'Finish a Hard mode dive without a miss', test: has(1, 'hardCleanDives') },
  { id: 'library-run', name: 'Library Run', desc: 'Seven One in a Gelos in one dive', test: has(7, 'maxGelos') },
  { id: 'marathon', name: 'Marathon', desc: 'Drive 42.2 km in total', test: has(42195, 'meters') },
  { id: 'dives-50', name: 'Lifer', desc: 'Finish 50 dives', test: has(50, 'dives'), reward: { kind: 'extra', value: 'spoiler:wing', label: 'Big wing spoiler' } },
];

export const achievementById = id => ACHIEVEMENTS.find(a => a.id === id) || null;

// Badges the progress satisfies but hasn't been given yet.
export const newAchievements = p => ACHIEVEMENTS.filter(a => !p.achievements?.[a.id] && a.test(p)).map(a => a.id);

// The badge that unlocks a reward, if any.
export const rewardBadge = (kind, value) =>
  ACHIEVEMENTS.find(a => a.reward?.kind === kind && String(a.reward.value).toLowerCase() === String(value).toLowerCase()) || null;

// Rewards no badge gives are always available.
export function isRewardUnlocked(p, kind, value) {
  const badge = rewardBadge(kind, value);
  return !badge || !!p.achievements?.[badge.id];
}
