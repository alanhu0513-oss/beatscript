import test from 'node:test';
import assert from 'node:assert/strict';
import { MidiInput, midiNoteName } from '../src/midi-input.js';

test('MIDI note names use sharp spelling and standard octaves', () => {
  assert.equal(midiNoteName(60), 'C4');
  assert.equal(midiNoteName(61), 'C#4');
  assert.equal(midiNoteName(59), 'B3');
  assert.equal(midiNoteName(69), 'A4');
});

test('MIDI messages invoke velocity-aware note callbacks', () => {
  const noteOns = [];
  const noteOffs = [];
  const input = new MidiInput({
    onNoteOn: (event) => noteOns.push(event),
    onNoteOff: (event) => noteOffs.push(event),
  });

  input.handleMessage({ data: new Uint8Array([0x90, 60, 127]) });
  input.handleMessage({ data: new Uint8Array([0x90, 64, 0]) });
  input.handleMessage({ data: new Uint8Array([0x80, 60, 0]) });
  input.handleMessage({ data: new Uint8Array([0x90, 60]) });

  assert.equal(noteOns.length, 1);
  assert.deepEqual(noteOns[0], { note: 60, name: 'C4', velocity: 1, channel: 0 });
  assert.equal(noteOffs.length, 2);
  assert.equal(noteOffs[0].name, 'E4');
  assert.equal(noteOffs[1].name, 'C4');
});
