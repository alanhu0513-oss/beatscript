import test from 'node:test';
import assert from 'node:assert/strict';
import { getStepDuration, getSwingOffset } from '../src/scheduler.js';

test('step duration follows tempo', () => {
  assert.equal(getStepDuration(120), 0.125);
  assert.equal(getStepDuration(60), 0.25);
});

test('swing only delays odd sixteenth steps', () => {
  const duration = getStepDuration(120);
  assert.equal(getSwingOffset({ stepInBar: 0, swing: 0.5 }, duration), 0);
  assert.equal(getSwingOffset({ stepInBar: 2, swing: 0.5 }, duration), 0);
  assert.ok(Math.abs(getSwingOffset({ stepInBar: 1, swing: 0.5 }, duration) - duration * 0.5 * 0.34) < 1e-12);
});
