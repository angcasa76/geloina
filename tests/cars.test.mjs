import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, CLAM_COLORS, carById, clamSwap, DEFAULT_CAR, isHexColor } from '../js/scene/cars.js';
import { SPRITES } from '../js/scene/sprites.js';

test('every car sprite is a clean rectangle with colours for each letter', () => {
  assert.ok(CARS.length >= 8);
  assert.equal(new Set(CARS.map(c => c.id)).size, CARS.length);
  for (const car of CARS) {
    const w = car.rows[0].length;
    assert.ok(car.rows.every(r => r.length === w), `${car.id} rows differ in width`);
    for (const ch of new Set(car.rows.join(''))) if (ch !== '.') assert.ok(isHexColor(car.colors[ch]), `${car.id} has no colour for ${ch}`);
    for (const x of car.wheels) assert.ok(x > 4 && x < w - 4, `${car.id} wheel at ${x}`);
    assert.ok(car.light[0] < w && car.light[1] < car.rows.length);
  }
});

test('the Geloina can be seen through every car\'s window', () => {
  for (const car of CARS) {
    const [cx, cy] = car.clam;
    let seen = 0;
    SPRITES.clam.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch !== '.' && 'Bb'.includes(car.rows[cy + r]?.[cx + c] ?? '')) seen++;
    }));
    assert.ok(seen >= 8, `${car.id}: only ${seen} clam pixels visible`);
  }
});

test('unknown car ids fall back to the default car', () => {
  assert.equal(carById('nope').id, DEFAULT_CAR);
  assert.equal(carById('gt3-rs').name, 'Porsche 911 GT3 RS');
});

test('any shell colour gives a darker outline and lighter rings', () => {
  const lum = h => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0);
  for (const { shell } of CLAM_COLORS) {
    const s = clamSwap(shell);
    assert.equal(s.C, shell);
    assert.ok(lum(s.d) < lum(s.C) && lum(s.c) !== lum(s.C), shell);
  }
  assert.ok(isHexColor(clamSwap('not a colour').C));
});

import { isUnlocked, nextCarUnlock, carsUnlockedBetween } from '../js/scene/cars.js';

test('a few cars are free and the rest unlock by lifetime distance', () => {
  const free = CARS.filter(c => isUnlocked(c, 0));
  assert.ok(free.length >= 3 && free.some(c => c.id === DEFAULT_CAR));
  assert.ok(!isUnlocked(carById('gt3-rs'), 0));
  assert.ok(isUnlocked(carById('gt3-rs'), 1e9));
});

test('the next car to unlock and the ones a dive just unlocked', () => {
  const next = nextCarUnlock(0);
  assert.ok(next && next.unlockAt > 0);
  assert.ok(CARS.every(c => c.unlockAt === 0 || c.unlockAt >= next.unlockAt));
  assert.equal(nextCarUnlock(1e9), null);
  assert.deepEqual(carsUnlockedBetween(next.unlockAt - 1, next.unlockAt).map(c => c.id), [next.id]);
  assert.deepEqual(carsUnlockedBetween(0, 0), []);
});

test('the car ladder is long: the GT3 RS takes 2,500 km', () => {
  assert.equal(carById('gt3-rs').unlockAt, 2500000);
  const paid = CARS.filter(c => c.unlockAt > 0).map(c => c.unlockAt).sort((a, b) => a - b);
  assert.ok(paid[0] >= 60000, 'even the first unlock takes a while');
});
