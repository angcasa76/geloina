import test from 'node:test';
import assert from 'node:assert/strict';
import { HORNS, hornById, DEFAULT_HORN } from '../js/audio.js';

test('every horn has a name and playable notes', () => {
  assert.ok(HORNS.length >= 6);
  assert.equal(new Set(HORNS.map(h => h.id)).size, HORNS.length);
  for (const h of HORNS) {
    assert.ok(h.name && h.notes.length, h.id);
    for (const n of h.notes) assert.ok(n.freq > 20 && n.freq < 5000 && n.dur > 0 && n.dur <= 1.2, h.id);
    const end = Math.max(...h.notes.map(n => (n.at || 0) + n.dur));
    assert.ok(end <= 1.6, `${h.id} lasts ${end}s; a wrong guess should not drag`);
  }
});

test('unknown horns fall back to the classic one', () => {
  assert.equal(hornById('nope').id, DEFAULT_HORN);
});
