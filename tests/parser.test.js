import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProgram, INSTRUMENT_CATALOG } from '../src/parser.js';
import { PRESETS } from '../src/presets.js';

test('every bundled preset compiles', () => {
  for (const preset of PRESETS) {
    const program = parseProgram(preset.code);
    assert.ok(program.totalBars > 0, `${preset.id} should contain bars`);
    assert.ok(program.tempo >= 40 && program.tempo <= 240);
    assert.ok(program.sections.length > 0);
  }
});

test('language supports chords, ties, mix, sends, swing, and automation', () => {
  const code = `tempo 132
swing 0.2
fx reverb 0.3
mix bass pan -0.15
mix bass level 0.8
send bass reverb 0.5

section A {
  distort 0.4
  kick x...x...x...x...
  bass C2 . Eb2 . G2 . Bb2 . C3 . Bb2 . G2 . Eb2 .
  lead [C4 E4 G4] ~ ~ ~ D4 . . . F4 . . . G4 . . .
}`;

  const program = parseProgram(code);
  assert.equal(program.tempo, 132);
  assert.equal(program.totalBars, 1);
  assert.equal(program.sections[0].name, 'A');
  assert.equal(program.steps[0].swing, 0.2);
  assert.equal(program.steps[0].distortion, 0.4);
  assert.equal(program.steps[0].fx.reverb, 0.3);
  assert.deepEqual(program.steps[0].mix.bass, { pan: -0.15, level: 0.8 });
  assert.deepEqual(program.steps[0].sends.bass, { reverb: 0.5 });

  const chord = program.steps[0].triggers.find((trigger) => trigger.instrument === 'lead');
  assert.deepEqual(chord.notes, ['C4', 'E4', 'G4']);
  assert.equal(chord.durationSteps, 4);

  const fifthStep = program.steps[4].triggers.find((trigger) => trigger.instrument === 'lead');
  assert.equal(fifthStep.note, 'D4');
  assert.equal(fifthStep.durationSteps, 1);

  const bassStep = program.steps[2].triggers.find((trigger) => trigger.instrument === 'bass');
  assert.equal(bassStep.note, 'Eb2');
});

test('repeat expands bars and preserves section metadata', () => {
  const program = parseProgram(`section Loop {
  repeat 3 {
    kick x...x...x...x...
  }
}`);
  assert.equal(program.totalBars, 3);
  assert.equal(program.sections[0].startBar, 0);
  assert.equal(program.sections[0].barCount, 3);
});

test('ties must follow a note and report the source line', () => {
  assert.throws(
    () => parseProgram('section A {\n  lead ~...............\n}'),
    (error) => error.name === 'SyntaxError' && error.line === 2 && /tie must follow/i.test(error.message),
  );
});

test('unknown instruments report their line', () => {
  assert.throws(
    () => parseProgram('section A {\n  kazoo x...x...\n}'),
    (error) => error.line === 2 && /unknown (instrument|statement)/i.test(error.message),
  );
});

test('catalog exposes 22 instruments and signed automation numbers parse', () => {
  assert.equal(INSTRUMENT_CATALOG.length, 22);
  const program = parseProgram(`mix bass pan -0.25
section A {
  kick x...x...x...x...
}`);
  assert.equal(program.steps[0].mix.bass.pan, -0.25);
});
