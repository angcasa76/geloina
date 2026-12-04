import { test } from 'node:test';
import assert from 'node:assert/strict';
import { complete } from '../tools/build-lists.mjs';

test('completing a list keeps the hand-picked stars on top and adds every data answer by fame', () => {
  const seed = [
    { name: 'Toronto', tier: 'alex' }, { name: 'Montreal', tier: 'alex' }, { name: 'Moose Jaw', tier: 'gelo' },
    { name: 'Gander', tier: 'triston' }, { name: 'Kitchener', tier: 'ryan', aliases: ['KW'] },
  ];
  const data = [{ name: 'Mississauga', fame: 700000 }, { name: 'Kitchener', fame: 250000 }, { name: 'Tiny Place', fame: 1000 },
    { name: 'Moose Jaw', fame: 33000 }, ...Array.from({ length: 30 }, (_, i) => ({ name: `Town ${i}`, fame: 5000 - i }))];
  const out = complete(seed, data);
  assert.deepEqual(out.slice(0, 2).map(a => a.name), ['Toronto', 'Montreal']);
  assert.equal(out.length, 37);
  assert.equal(out.filter(a => a.name === 'Kitchener').length, 1);
  assert.deepEqual(out.find(a => a.name === 'Kitchener').aliases, ['KW']);
  assert.equal(out.filter(a => a.tier === 'gelo').length, 1);
  assert.equal(out.find(a => a.tier === 'gelo').name, 'Tiny Place');
  assert.equal(out.find(a => a.name === 'Gander').tier, 'triston');
  const names = out.map(a => a.name);
  assert.ok(names.indexOf('Mississauga') < names.indexOf('Moose Jaw') && names.indexOf('Moose Jaw') < names.indexOf('Town 0'));
});
