import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Prompts so vague that no answer list could be complete ("Name a toy") were replaced by specific ones.
const TOO_GENERAL = ['Name a toy', 'Name a job', 'Name a dessert', 'Name a breakfast food', 'Name a phone app', 'Name a video game',
  'Name an item of clothing', 'Name an illness or disease', 'Name a famous athlete', 'Name a movie villain', 'Name a business leader'];

test('seed prompts are specific, not catch-all categories', () => {
  const texts = fs.readdirSync('data/seed').filter(f => f !== 'genres.json')
    .flatMap(f => JSON.parse(fs.readFileSync(`data/seed/${f}`, 'utf8')).map(p => p.text.replace(/\s*\(.*$/, '')));
  for (const bad of TOO_GENERAL) assert.ok(!texts.includes(bad), `"${bad}" is too general`);
});
