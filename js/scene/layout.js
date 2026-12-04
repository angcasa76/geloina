import { tierById, resultScore } from '../tiers.js';

export const PX_PER_M = 0.5;      // world pixels per meter
export const START_X = 160;       // car's world x at 0 m (just past the gates)
export const GATES_X = 120;       // gates' world x

export const TIER_BUILDING = {
  gelo: 'taylor', ryan: 'weldon', niall: 'aceb', meelad: 'ucc', triston: 'middlesex', alex: 'alumni',
};

export function worldXFor(meters) {
  return START_X + meters * PX_PER_M;
}

// Buildings along the road: one per accepted result, standing where the car stopped.
export function placeBuildings(results) {
  let meters = 0;
  const out = [];
  for (const r of results) {
    const t = tierById(r.tierId);
    if (!t || t.id === 'miss') continue;
    meters += resultScore(r).meters;
    out.push({ kind: TIER_BUILDING[t.id], tierId: t.id, x: worldXFor(meters) });
  }
  return out;
}
