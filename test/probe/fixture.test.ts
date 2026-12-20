import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// fixtures/local-seed.json is never committed: it exists only in a working tree where someone created it.
// #region fixture
test('reads the seed file the test depends on', () => {
  const seed = JSON.parse(readFileSync('fixtures/local-seed.json', 'utf8'));
  assert.equal(seed.notes.length, 2);
});
// #endregion
