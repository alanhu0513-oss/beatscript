import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProgram } from '../src/parser.js';
import { buildMidiFile } from '../src/midi.js';

const decoder = new TextDecoder();

function readUint16(bytes, offset) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32(bytes, offset) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function readVariable(bytes, offset) {
  let value = 0;
  let cursor = offset;
  let byte = 0;
  do {
    byte = bytes[cursor++];
    value = (value << 7) | (byte & 0x7f);
  } while (byte & 0x80);
  return [value, cursor];
}

function parseTrack(data) {
  const events = [];
  let cursor = 0;
  let tick = 0;

  while (cursor < data.length) {
    const [delta, afterDelta] = readVariable(data, cursor);
    cursor = afterDelta;
    tick += delta;

    const status = data[cursor++];
    if (status === 0xff) {
      const metaType = data[cursor++];
      const [length, afterLength] = readVariable(data, cursor);
      cursor = afterLength;
      const payload = data.slice(cursor, cursor + length);
      cursor += length;
      events.push({ tick, type: 'meta', metaType, payload });
      if (metaType === 0x2f) break;
      continue;
    }

    const command = status & 0xf0;
    const channel = status & 0x0f;
    const first = data[cursor++];
    const second = command === 0xc0 || command === 0xd0 ? null : data[cursor++];
    events.push({ tick, type: 'midi', command, channel, first, second });
  }

  return events;
}

function parseFile(bytes) {
  assert.equal(decoder.decode(bytes.slice(0, 4)), 'MThd');
  assert.equal(readUint32(bytes, 4), 6);

  const format = readUint16(bytes, 8);
  const trackCount = readUint16(bytes, 10);
  const division = readUint16(bytes, 12);
  const tracks = [];
  let cursor = 14;

  while (cursor < bytes.length) {
    assert.equal(decoder.decode(bytes.slice(cursor, cursor + 4)), 'MTrk');
    const length = readUint32(bytes, cursor + 4);
    const data = bytes.slice(cursor + 8, cursor + 8 + length);
    tracks.push(parseTrack(data));
    cursor += 8 + length;
  }

  assert.equal(tracks.length, trackCount);
  return { format, trackCount, division, tracks };
}

const code = `tempo 120
swing 0.5

section A {
  kick .x.x.x.x.x.x.x.x
  bass C2 ~ . Eb2 . G2 . . C3 . . . G2 . . .
  lead [C4 E4] ~ G4 . . . . . . . . . . . . .
}`;

test('MIDI export writes a format 1 file with conductor and instrument tracks', () => {
  const program = parseProgram(code);
  const result = buildMidiFile(program, { fileName: 'test.mid', title: 'Test Song' });
  const parsed = parseFile(result.bytes);

  assert.equal(result.fileName, 'test.mid');
  assert.equal(result.blob.type, 'audio/midi');
  assert.equal(parsed.format, 1);
  assert.equal(parsed.division, 480);
  assert.equal(parsed.trackCount, 4);

  const conductor = parsed.tracks[0];
  const title = conductor.find((event) => event.type === 'meta' && event.metaType === 0x03);
  assert.equal(decoder.decode(title.payload), 'Test Song');
  assert.ok(conductor.some((event) => event.type === 'meta' && event.metaType === 0x51));
  assert.ok(conductor.some((event) => event.type === 'meta' && event.metaType === 0x06 && decoder.decode(event.payload) === 'A'));

  const kick = parsed.tracks[1];
  assert.ok(kick.some((event) => event.type === 'midi' && event.command === 0x90 && event.channel === 9 && event.first === 36 && event.tick === 140));
  assert.ok(kick.some((event) => event.type === 'midi' && event.command === 0x90 && event.first === 36 && event.tick === 380));

  const bass = parsed.tracks[2];
  assert.ok(bass.some((event) => event.type === 'midi' && event.command === 0xc0 && event.channel === 1 && event.first === 38));
  assert.ok(bass.some((event) => event.type === 'midi' && event.command === 0x90 && event.first === 36 && event.tick === 0));
  assert.ok(bass.some((event) => event.type === 'midi' && event.command === 0x80 && event.first === 36 && event.tick === 238));
  assert.ok(bass.some((event) => event.type === 'midi' && event.command === 0x90 && event.tick === 380));

  const lead = parsed.tracks[3];
  assert.ok(lead.some((event) => event.type === 'midi' && event.command === 0x90 && event.first === 60 && event.tick === 0));
  assert.ok(lead.some((event) => event.type === 'midi' && event.command === 0x90 && event.first === 64 && event.tick === 0));
  assert.ok(lead.some((event) => event.type === 'midi' && event.command === 0x90 && event.first === 67 && event.tick === 240));
});

test('MIDI export rejects empty programs', () => {
  assert.throws(() => buildMidiFile({ steps: [] }), /no music/i);
});
