import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyAt } from '../js/scene/sky.js';
import { SPRITES, PALETTE } from '../js/scene/sprites.js';
import { PX_PER_M, worldXFor, placeBuildings, TIER_BUILDING } from '../js/scene/layout.js';

test('sky goes from day at 0 m to night at 7000 m', () => {
  const day = skyAt(0), night = skyAt(7000), mid = skyAt(3500);
  assert.equal(day.night, 0);
  assert.equal(night.night, 1);
  assert.ok(mid.night >= 0 && mid.night < 0.5);
  assert.match(day.top, /^#[0-9a-f]{6}$/);
  assert.notEqual(day.top, night.top);
  assert.deepEqual(skyAt(99999), skyAt(7000));
});

test('sprites are rectangular and only use palette colours', () => {
  for (const [name, rows] of Object.entries(SPRITES)) {
    const w = rows[0].length;
    for (const r of rows) {
      assert.equal(r.length, w, `${name} row width`);
      for (const ch of r) assert.ok(ch === '.' || ch in PALETTE, `${name} uses unknown "${ch}"`);
    }
  }
});

test('world position scales with meters', () => {
  assert.equal(PX_PER_M, 0.5);
  assert.equal(worldXFor(0), worldXFor(0));
  assert.equal(worldXFor(1000) - worldXFor(0), 500);
});

test('each result places its tier building where the car stops; misses place nothing', () => {
  const placed = placeBuildings([{ tierId: 'alex' }, { tierId: 'miss' }, { tierId: 'gelo' }]);
  assert.deepEqual(placed.map(p => p.kind), ['alumni', 'taylor']);
  assert.equal(placed[0].x, worldXFor(100));
  assert.equal(placed[1].x, worldXFor(1100));
  assert.deepEqual(TIER_BUILDING, { gelo: 'taylor', ryan: 'weldon', niall: 'aceb', meelad: 'ucc', triston: 'middlesex', alex: 'alumni' });
});
