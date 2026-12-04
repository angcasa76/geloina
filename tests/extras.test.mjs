import test from 'node:test';
import assert from 'node:assert/strict';
import { carById, dressCar, EXTRAS } from '../js/scene/cars.js';

const lum = h => [1, 3, 5].reduce((a, i) => a + parseInt(h.slice(i, i + 2), 16), 0);

test('stock extras leave the car as drawn', () => {
  const car = carById('civic');
  const d = dressCar(car, {});
  assert.deepEqual(d.rows, car.rows);
  assert.deepEqual(d.colors, car.colors);
});

test('custom paint recolours the body and shades the lower panels darker', () => {
  const d = dressCar(carById('civic'), { paint: '#4f2683' });
  assert.equal(d.colors.X, '#4f2683');
  assert.ok(lum(d.colors.s) < lum(d.colors.X));
});

test('rims and tint change wheels and glass', () => {
  const car = carById('audi-a5');
  const d = dressCar(car, { rims: '#d4a017', tint: 'limo' });
  assert.equal(d.rim.spoke, '#d4a017');
  assert.ok(lum(d.colors.B) < lum(car.colors.B) && lum(d.colors.b) < lum(car.colors.b));
});

test('a spoiler adds pixels behind the roof and keeps the clam in the window', () => {
  for (const kind of ['lip', 'wing']) {
    const car = carById('audi-a5');
    const d = dressCar(car, { spoiler: kind });
    assert.equal(d.rows.length - car.rows.length, d.clam[1] - car.clam[1], 'clam shifts with added rows');
    assert.ok(d.rows.every(r => r.length === d.rows[0].length));
    assert.ok(d.rows.join('').split('K').length > car.rows.join('').split('K').length, kind);
  }
  const gt3 = carById('gt3-rs');
  assert.deepEqual(dressCar(gt3, { spoiler: 'wing' }).rows, gt3.rows, 'the GT3 RS already has a wing');
});

test('a racing stripe paints a band along the body', () => {
  const d = dressCar(carById('golf-r'), { stripe: true });
  assert.ok(d.rows.join('').includes('S') && d.colors.S);
});

test('every extra option has a label', () => {
  for (const [k, opts] of Object.entries(EXTRAS)) for (const o of opts) assert.ok(o.label, `${k} ${o.value}`);
});
