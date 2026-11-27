import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characterGuidance } from './characterGuidance.ts';

test('reports warnings only outside the inclusive recommended bounds', () => {
  for (const [minimum, maximum] of [
    [30, 50],
    [40, 100],
  ]) {
    assert.equal(characterGuidance('a'.repeat(minimum - 1), minimum, maximum).warning, 'below');
    assert.equal(characterGuidance('a'.repeat(minimum), minimum, maximum).warning, null);
    assert.equal(characterGuidance('a'.repeat(maximum), minimum, maximum).warning, null);
    assert.equal(characterGuidance('a'.repeat(maximum + 1), minimum, maximum).warning, 'above');
  }
});

test('counts user-perceived characters including composed accents and emoji', () => {
  assert.equal(characterGuidance('e\u0301👨‍👩‍👧‍👦🇨🇦', 1, 5).count, 3);
});
