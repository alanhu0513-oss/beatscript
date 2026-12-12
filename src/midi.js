import { INSTRUMENT_CATALOG } from './parser.js';
import { noteToMidi } from './synth.js';

const PPQ = 480;
const STEPS_PER_BAR = 16;
const TICKS_PER_STEP = PPQ / 4;
const DRUM_CHANNEL = 9;
const DRUM_NOTES = Object.freeze({
  kick: 36,
  snare: 38,
  hat: 42,
  openhat: 46,
  clap: 39,
  rim: 37,
  tom: 45,
  crash: 49,
  ride: 51,
  shaker: 70,
  cowbell: 56,
});
const PROGRAMS = Object.freeze({
  sub: 38,
  bass: 38,
  acid: 39,
  pluck: 45,
  keys: 4,
  pad: 89,
  lead: 81,
  horn: 61,
  strings: 48,
  organ: 19,
  choir: 52,
});

function variableLength(value) {
  let remaining = Math.max(0, Math.floor(value));
  const bytes = [remaining & 0x7f];
  remaining >>= 7;
  while (remaining > 0) {
    bytes.unshift((remaining & 0x7f) | 0x80);
    remaining >>= 7;
  }
  return bytes;
}

function uint32(value) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function uint16(value) {
  return [(value >>> 8) & 0xff, value & 0xff];
}

function textBytes(value) {
  return [...new TextEncoder().encode(value)];
}

class MidiTrack {
  constructor(name) {
    this.name = name;
    this.events = [];
    this.order = 0;
  }

  add(tick, bytes, priority = 5) {
    this.events.push({ tick: Math.max(0, Math.round(tick)), bytes, priority, order: this.order });
    this.order += 1;
  }

  meta(tick, type, payload, priority = 0) {
    this.add(tick, [0xff, type, ...variableLength(payload.length), ...payload], priority);
  }

  build() {
    const events = [...this.events].sort((a, b) => a.tick - b.tick || a.priority - b.priority || a.order - b.order);
    const bytes = [];
    let cursor = 0;

    for (const event of events) {
      bytes.push(...variableLength(event.tick - cursor), ...event.bytes);
      cursor = event.tick;
    }

    bytes.push(0x00, 0xff, 0x2f, 0x00);
    return bytes;
  }
}

function trackChunk(track) {
  const data = track.build();
  return [...textBytes('MTrk'), ...uint32(data.length), ...data];
}

function assignChannels() {
  const channels = new Map();
  let channel = 0;

  for (const instrument of INSTRUMENT_CATALOG) {
    if (!instrument.root) {
      channels.set(instrument.name, DRUM_CHANNEL);
      continue;
    }
    if (channel === DRUM_CHANNEL) channel += 1;
    channels.set(instrument.name, channel);
    channel += 1;
  }

  return channels;
}

export function buildMidiFile(program, options = {}) {
  if (!program || !Array.isArray(program.steps) || program.steps.length === 0) {
    throw new Error('There is no music to export');
  }

  const channels = assignChannels();
  const grouped = new Map();
  const usedInstruments = new Set();

  for (const step of program.steps) {
    const swingTicks = step.stepInBar % 2 === 0
      ? 0
      : TICKS_PER_STEP * (step.swing || 0) * 0.34;
    const onTick = step.index * TICKS_PER_STEP + Math.round(swingTicks);

    for (const trigger of step.triggers) {
      if (!grouped.has(trigger.instrument)) grouped.set(trigger.instrument, []);
      grouped.get(trigger.instrument).push({ trigger, onTick });
      usedInstruments.add(trigger.instrument);
    }
  }

  const conductor = new MidiTrack('Conductor');
  conductor.meta(0, 0x03, textBytes(options.title || 'BeatScript Song'));
  conductor.meta(0, 0x51, [
    (Math.round(60000000 / program.tempo) >>> 16) & 0xff,
    (Math.round(60000000 / program.tempo) >>> 8) & 0xff,
    Math.round(60000000 / program.tempo) & 0xff,
  ]);
  conductor.meta(0, 0x58, [4, 2, 24, 8]);

  for (const section of program.sections) {
    conductor.meta(section.startBar * STEPS_PER_BAR * TICKS_PER_STEP, 0x06, textBytes(section.name));
  }

  const tracks = [conductor];

  for (const instrument of INSTRUMENT_CATALOG) {
    if (!usedInstruments.has(instrument.name)) continue;

    const channel = channels.get(instrument.name);
    const isDrum = !instrument.root;
    const track = new MidiTrack(instrument.label);
    track.meta(0, 0x03, textBytes(instrument.label));

    if (!isDrum) {
      track.add(0, [0xc0 | channel, PROGRAMS[instrument.name] ?? 0], 1);
    }

    for (const { trigger, onTick } of grouped.get(instrument.name)) {
      const velocity = Math.max(1, Math.min(127, Math.round((trigger.velocity || 1) * 100)));
      const length = isDrum
        ? TICKS_PER_STEP / 2
        : Math.max(1, (trigger.durationSteps || 1) * TICKS_PER_STEP - 2);

      const notes = isDrum
        ? [DRUM_NOTES[instrument.name]]
        : (trigger.notes && trigger.notes.length ? trigger.notes : trigger.note ? [trigger.note] : []);

      for (const note of notes) {
        if (note === null || note === undefined) continue;
        const midiNote = isDrum ? note : noteToMidi(note);
        track.add(onTick, [0x90 | channel, midiNote, velocity], 4);
        track.add(onTick + length, [0x80 | channel, midiNote, 0], 3);
      }
    }

    tracks.push(track);
  }

  const header = [
    ...textBytes('MThd'),
    ...uint32(6),
    ...uint16(1),
    ...uint16(tracks.length),
    ...uint16(PPQ),
  ];
  const bytes = new Uint8Array([...header, ...tracks.flatMap(trackChunk)]);

  return {
    bytes,
    blob: new Blob([bytes], { type: 'audio/midi' }),
    fileName: options.fileName || 'beatscript.mid',
    trackCount: tracks.length,
    ppq: PPQ,
  };
}

export function downloadMidi(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
