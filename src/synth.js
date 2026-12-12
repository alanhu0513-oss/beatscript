const PITCH_CLASS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTAL = { '': 0, '#': 1, b: -1 };
const NOTE_PATTERN = /^([A-Ga-g])([#b]?)(-?\d+)$/;
const noiseCache = new WeakMap();
const impulseCache = new WeakMap();

export const DEFAULT_ROOTS = Object.freeze({
  sub: 'C1',
  bass: 'C2',
  acid: 'C2',
  pluck: 'C4',
  keys: 'C4',
  pad: 'C4',
  lead: 'C4',
  horn: 'C4',
  strings: 'C4',
  organ: 'C3',
  choir: 'C4',
});

export const INSTRUMENT_NAMES = Object.freeze([
  'kick', 'snare', 'hat', 'openhat', 'clap', 'rim', 'tom', 'crash', 'ride', 'shaker', 'cowbell',
  'sub', 'bass', 'acid', 'pluck', 'keys', 'pad', 'lead', 'horn', 'strings', 'organ', 'choir',
]);

export function noteToMidi(note) {
  const match = NOTE_PATTERN.exec(note);
  if (!match) {
    throw new Error(`Invalid note "${note}"`);
  }
  const pitch = match[1].toUpperCase();
  const accidental = ACCIDENTAL[match[2]] ?? 0;
  const octave = Number(match[3]);
  return (octave + 1) * 12 + PITCH_CLASS[pitch] + accidental;
}

export function noteToFrequency(note) {
  return 440 * 2 ** ((noteToMidi(note) - 69) / 12);
}

export function makeDistortionCurve(amount = 1) {
  const samples = 4096;
  const curve = new Float32Array(samples);
  const intensity = 1 + amount * 8;
  for (let index = 0; index < samples; index += 1) {
    const x = (index / (samples - 1)) * 2 - 1;
    curve[index] = Math.tanh(x * intensity);
  }
  return curve;
}

function getNoiseBuffer(context) {
  const cached = noiseCache.get(context);
  if (cached) return cached;

  const length = Math.max(1, Math.floor(context.sampleRate));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    data[index] = Math.random() * 2 - 1;
  }
  noiseCache.set(context, buffer);
  return buffer;
}

function getImpulseBuffer(context) {
  const cached = impulseCache.get(context);
  if (cached) return cached;

  const duration = 2.8;
  const length = Math.floor(context.sampleRate * duration);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      const t = index / length;
      const decay = (1 - t) ** 3.2;
      const early = index < context.sampleRate * 0.08 ? (1 - index / (context.sampleRate * 0.08)) * 0.35 : 0;
      data[index] = ((Math.random() * 2 - 1) * decay + (Math.random() * 2 - 1) * early) * (channel === 0 ? 1 : 0.92);
    }
  }
  impulseCache.set(context, buffer);
  return buffer;
}

function safeTime(time) {
  return Math.max(0, Number.isFinite(time) ? time : 0);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function setParam(param, value, time) {
  const when = safeTime(time);
  param.cancelScheduledValues(when);
  param.setValueAtTime(value, when);
}

function createNoise(context) {
  const source = context.createBufferSource();
  source.buffer = getNoiseBuffer(context);
  return source;
}

function connectChain(nodes, destination) {
  let current = nodes[0];
  for (let index = 1; index < nodes.length; index += 1) {
    current.connect(nodes[index]);
    current = nodes[index];
  }
  current.connect(destination);
  return current;
}

function makeBiquad(context, type, frequency, q = 0.707, gain = 0) {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.setValueAtTime(frequency, 0);
  node.Q.setValueAtTime(q, 0);
  node.gain.setValueAtTime(gain, 0);
  return node;
}

function makeGain(context, value = 1) {
  const node = context.createGain();
  node.gain.setValueAtTime(value, 0);
  return node;
}

function playKick(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const osc = context.createOscillator();
  const click = context.createOscillator();
  const clickGain = makeGain(context, 0.0001);
  const gain = makeGain(context, 0.0001);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, start);
  osc.frequency.exponentialRampToValueAtTime(34, start + 0.16);
  click.type = 'square';
  click.frequency.setValueAtTime(900, start);
  click.frequency.exponentialRampToValueAtTime(120, start + 0.02);
  clickGain.gain.setValueAtTime(0.08 * velocity, start);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.02);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(1.0 * velocity, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.28, duration * 1.2));
  osc.connect(gain);
  click.connect(clickGain);
  clickGain.connect(gain);
  gain.connect(destination);
  osc.start(start);
  click.start(start);
  osc.stop(start + 0.5);
  click.stop(start + 0.03);
  return [osc, click];
}

function playSnare(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const noise = createNoise(context);
  const noiseFilter = makeBiquad(context, 'highpass', 1400, 0.7);
  const noiseGain = makeGain(context, 0.0001);
  const body = context.createOscillator();
  const bodyGain = makeGain(context, 0.0001);
  noiseGain.gain.setValueAtTime(0.7 * velocity, start);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
  body.type = 'triangle';
  body.frequency.setValueAtTime(220, start);
  body.frequency.exponentialRampToValueAtTime(140, start + 0.04);
  bodyGain.gain.setValueAtTime(0.35 * velocity, start);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);
  connectChain([noise, noiseFilter, noiseGain], destination);
  connectChain([body, bodyGain], destination);
  noise.start(start);
  noise.stop(start + 0.22);
  body.start(start);
  body.stop(start + 0.14);
  return [noise, body];
}

function playHat(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const noise = createNoise(context);
  const hp = makeBiquad(context, 'highpass', 7200, 0.8);
  const bp = makeBiquad(context, 'bandpass', 9500, 0.8);
  const gain = makeGain(context, 0.0001);
  gain.gain.setValueAtTime(0.34 * velocity, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
  connectChain([noise, hp, bp, gain], destination);
  noise.start(start);
  noise.stop(start + 0.07);
  return [noise];
}

function playOpenHat(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const noise = createNoise(context);
  const hp = makeBiquad(context, 'highpass', 6200, 0.7);
  const bp = makeBiquad(context, 'bandpass', 8500, 0.6);
  const gain = makeGain(context, 0.0001);
  gain.gain.setValueAtTime(0.28 * velocity, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.18, duration * 0.7));
  connectChain([noise, hp, bp, gain], destination);
  noise.start(start);
  noise.stop(start + 0.35);
  return [noise];
}

function playClap(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const nodes = [];
  [0, 0.012, 0.024, 0.038].forEach((offset, index) => {
    const noise = createNoise(context);
    const bp = makeBiquad(context, 'bandpass', 1800, 0.7);
    const gain = makeGain(context, 0.0001);
    const when = start + offset;
    const level = (index === 3 ? 0.55 : 0.22) * velocity;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(level, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + (index === 3 ? 0.16 : 0.03));
    connectChain([noise, bp, gain], destination);
    noise.start(when);
    noise.stop(when + 0.2);
    nodes.push(noise);
  });
  return nodes;
}

function playRim(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const osc = context.createOscillator();
  const oscGain = makeGain(context, 0.0001);
  const noise = createNoise(context);
  const hp = makeBiquad(context, 'highpass', 1800, 1);
  const noiseGain = makeGain(context, 0.0001);
  osc.type = 'square';
  osc.frequency.setValueAtTime(1200, start);
  osc.frequency.exponentialRampToValueAtTime(420, start + 0.015);
  oscGain.gain.setValueAtTime(0.2 * velocity, start);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.03);
  noiseGain.gain.setValueAtTime(0.12 * velocity, start);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.02);
  connectChain([osc, oscGain], destination);
  connectChain([noise, hp, noiseGain], destination);
  osc.start(start);
  osc.stop(start + 0.05);
  noise.start(start);
  noise.stop(start + 0.04);
  return [osc, noise];
}

function playTom(context, destination, time, duration, velocity = 1, note = 'G2') {
  const start = safeTime(time);
  const freq = noteToFrequency(note);
  const osc = context.createOscillator();
  const gain = makeGain(context, 0.0001);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 1.5, start);
  osc.frequency.exponentialRampToValueAtTime(freq, start + 0.08);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.55 * velocity, start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.22, duration * 0.9));
  connectChain([osc, gain], destination);
  osc.start(start);
  osc.stop(start + 0.4);
  return [osc];
}

function playCrash(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const noise = createNoise(context);
  const hp = makeBiquad(context, 'highpass', 5000, 0.4);
  const peak = makeBiquad(context, 'peaking', 8000, 0.7, 3);
  const gain = makeGain(context, 0.0001);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.45 * velocity, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.9, duration * 2.2));
  connectChain([noise, hp, peak, gain], destination);
  noise.start(start);
  noise.stop(start + 1.6);
  return [noise];
}

function playRide(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const nodes = [];
  [4200, 5600, 7800].forEach((freq, index) => {
    const osc = context.createOscillator();
    const gain = makeGain(context, 0.0001);
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq * (1 + index * 0.01), start);
    gain.gain.setValueAtTime(0.02 * velocity, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
    connectChain([osc, makeBiquad(context, 'bandpass', freq, 2), gain], destination);
    osc.start(start);
    osc.stop(start + 0.4);
    nodes.push(osc);
  });
  const noise = createNoise(context);
  const hp = makeBiquad(context, 'highpass', 6500, 0.8);
  const gain = makeGain(context, 0.0001);
  gain.gain.setValueAtTime(0.08 * velocity, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
  connectChain([noise, hp, gain], destination);
  noise.start(start);
  noise.stop(start + 0.6);
  nodes.push(noise);
  return nodes;
}

function playShaker(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const noise = createNoise(context);
  const hp = makeBiquad(context, 'highpass', 6000, 0.5);
  const bp = makeBiquad(context, 'bandpass', 9000, 0.8);
  const gain = makeGain(context, 0.0001);
  gain.gain.setValueAtTime(0.16 * velocity, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.08);
  connectChain([noise, hp, bp, gain], destination);
  noise.start(start);
  noise.stop(start + 0.1);
  return [noise];
}

function playCowbell(context, destination, time, duration, velocity = 1) {
  const start = safeTime(time);
  const gain = makeGain(context, 0.0001);
  const bp = makeBiquad(context, 'bandpass', 850, 2.2);
  const oscillators = [560, 845].map((freq) => {
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, start);
    osc.connect(bp);
    osc.start(start);
    osc.stop(start + 0.25);
    return osc;
  });
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.22 * velocity, start + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
  bp.connect(gain);
  gain.connect(destination);
  return oscillators;
}

function tonalEnvelope(gain, start, length, velocity, attack, peak, sustain, release) {
  const sustainLevel = peak * sustain;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * velocity), start + attack);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustainLevel * velocity), start + Math.min(length * 0.8, length + attack));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length + release);
}

function playSub(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.12, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.sub);
  const osc = context.createOscillator();
  const second = context.createOscillator();
  const secondGain = makeGain(context, 0.08);
  const filter = makeBiquad(context, 'lowpass', Math.min(700, frequency * 8), 0.8);
  const gain = makeGain(context, 0.0001);
  osc.type = 'sine';
  second.type = 'triangle';
  osc.frequency.setValueAtTime(frequency, start);
  second.frequency.setValueAtTime(frequency / 2, start);
  tonalEnvelope(gain, start, length, velocity, 0.015, 0.58, 0.85, 0.15);
  connectChain([osc, filter], gain);
  second.connect(secondGain);
  secondGain.connect(filter);
  gain.connect(destination);
  osc.start(start);
  second.start(start);
  osc.stop(start + length + 0.22);
  second.stop(start + length + 0.22);
  return [osc, second];
}

function playBass(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.1, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.bass);
  const sine = context.createOscillator();
  const triangle = context.createOscillator();
  const triangleGain = makeGain(context, 0.18);
  const filter = makeBiquad(context, 'lowpass', Math.max(180, Math.min(1200, frequency * 7)), 1.1);
  const gain = makeGain(context, 0.0001);
  sine.type = 'sine';
  triangle.type = 'triangle';
  sine.frequency.setValueAtTime(frequency, start);
  triangle.frequency.setValueAtTime(frequency / 2, start);
  tonalEnvelope(gain, start, length, velocity, 0.012, 0.5, 0.7, 0.14);
  connectChain([sine, filter], gain);
  triangle.connect(triangleGain);
  triangleGain.connect(filter);
  gain.connect(destination);
  sine.start(start);
  triangle.start(start);
  sine.stop(start + length + 0.2);
  triangle.stop(start + length + 0.2);
  return [sine, triangle];
}

function playAcid(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.08, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.acid);
  const osc = context.createOscillator();
  const filter = makeBiquad(context, 'lowpass', 220, 10);
  const gain = makeGain(context, 0.0001);
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(frequency, start);
  filter.frequency.setValueAtTime(Math.max(160, frequency * 1.5), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(700, frequency * 14), start + 0.02);
  filter.frequency.exponentialRampToValueAtTime(Math.max(180, frequency * 3), start + Math.max(0.08, length * 0.8));
  tonalEnvelope(gain, start, length, velocity, 0.005, 0.34, 0.55, 0.08);
  connectChain([osc, filter, gain], destination);
  osc.start(start);
  osc.stop(start + length + 0.12);
  return [osc];
}

function playPluck(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.06, Math.min(duration, 0.3));
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.pluck);
  const gain = makeGain(context, 0.0001);
  const filter = makeBiquad(context, 'lowpass', Math.min(7000, frequency * 8), 1.4);
  filter.frequency.setValueAtTime(Math.min(9000, frequency * 10), start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(500, frequency * 3), start + length);
  [0, 7].forEach((detune, index) => {
    const osc = context.createOscillator();
    osc.type = index === 0 ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(frequency, start);
    osc.detune.setValueAtTime(detune, start);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + length + 0.12);
  });
  tonalEnvelope(gain, start, length, velocity, 0.002, 0.36, 0.12, 0.12);
  filter.connect(gain);
  gain.connect(destination);
  return [];
}

function playKeys(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.12, Math.min(duration, 1.4));
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.keys);
  const gain = makeGain(context, 0.0001);
  const filter = makeBiquad(context, 'lowpass', 3400, 0.8);
  const oscA = context.createOscillator();
  const oscB = context.createOscillator();
  const oscBGain = makeGain(context, 0.34);
  oscA.type = 'triangle';
  oscB.type = 'sine';
  oscA.frequency.setValueAtTime(frequency, start);
  oscB.frequency.setValueAtTime(frequency * 2, start);
  tonalEnvelope(gain, start, length, velocity, 0.008, 0.34, 0.4, 0.22);
  oscA.connect(filter);
  oscB.connect(oscBGain);
  oscBGain.connect(filter);
  connectChain([filter, gain], destination);
  oscA.start(start);
  oscB.start(start);
  oscA.stop(start + length + 0.3);
  oscB.stop(start + length + 0.3);
  return [oscA, oscB];
}

function playPad(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.35, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.pad);
  const filter = makeBiquad(context, 'lowpass', 1500, 0.7);
  const gain = makeGain(context, 0.0001);
  tonalEnvelope(gain, start, length, velocity, Math.min(0.16, length * 0.28), 0.18, 0.85, Math.max(0.35, length * 0.35));
  [-9, 0, 9].forEach((detune) => {
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frequency, start);
    osc.detune.setValueAtTime(detune, start);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + length + Math.max(0.5, length * 0.4));
  });
  filter.connect(gain);
  gain.connect(destination);
  return [];
}

function playLead(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.1, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.lead);
  const filter = makeBiquad(context, 'lowpass', 3600, 1.5);
  const gain = makeGain(context, 0.0001);
  const lfo = context.createOscillator();
  const lfoGain = makeGain(context, 5);
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(5.2, start);
  lfo.connect(lfoGain);
  [0, -6, 6].forEach((detune, index) => {
    const osc = context.createOscillator();
    osc.type = index === 0 ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(frequency, start);
    osc.detune.setValueAtTime(detune, start);
    lfoGain.connect(osc.detune);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + length + 0.18);
  });
  tonalEnvelope(gain, start, length, velocity, 0.015, 0.2, 0.7, 0.18);
  connectChain([filter, gain], destination);
  lfo.start(start);
  lfo.stop(start + length + 0.18);
  return [lfo];
}

function playHorn(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.16, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.horn);
  const filter = makeBiquad(context, 'lowpass', 500, 2.4);
  const gain = makeGain(context, 0.0001);
  filter.frequency.setValueAtTime(420, start);
  filter.frequency.exponentialRampToValueAtTime(2600, start + 0.1);
  filter.frequency.exponentialRampToValueAtTime(1200, start + Math.max(0.24, length));
  [0, -8, 8].forEach((detune) => {
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frequency, start);
    osc.detune.setValueAtTime(detune, start);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + length + 0.22);
  });
  tonalEnvelope(gain, start, length, velocity, 0.025, 0.2, 0.8, 0.18);
  connectChain([filter, gain], destination);
  return [];
}

function playStrings(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.28, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.strings);
  const filter = makeBiquad(context, 'lowpass', 2800, 0.8);
  const gain = makeGain(context, 0.0001);
  tonalEnvelope(gain, start, length, velocity, Math.min(0.12, length * 0.2), 0.16, 0.9, Math.max(0.3, length * 0.3));
  [-11, -4, 5, 12].forEach((detune) => {
    const osc = context.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frequency, start);
    osc.detune.setValueAtTime(detune, start);
    osc.connect(filter);
    osc.start(start);
    osc.stop(start + length + Math.max(0.4, length * 0.35));
  });
  connectChain([filter, gain], destination);
  return [];
}

function playOrgan(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.1, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.organ);
  const gain = makeGain(context, 0.0001);
  const filter = makeBiquad(context, 'lowpass', 5000, 0.7);
  [1, 2, 3, 4].forEach((multiple, index) => {
    const osc = context.createOscillator();
    const partialGain = makeGain(context, [0.28, 0.16, 0.1, 0.06][index]);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency * multiple, start);
    osc.connect(partialGain);
    partialGain.connect(filter);
    osc.start(start);
    osc.stop(start + length + 0.16);
  });
  tonalEnvelope(gain, start, length, velocity, 0.008, 0.42, 0.88, 0.1);
  connectChain([filter, gain], destination);
  return [];
}

function playChoir(context, destination, note, time, duration, velocity = 1) {
  const start = safeTime(time);
  const length = Math.max(0.24, duration);
  const frequency = noteToFrequency(note || DEFAULT_ROOTS.choir);
  const gain = makeGain(context, 0.0001);
  const mixFilter = makeBiquad(context, 'lowpass', 2800, 0.5);
  tonalEnvelope(gain, start, length, velocity, Math.min(0.18, length * 0.25), 0.2, 0.88, Math.max(0.3, length * 0.3));
  [-7, 7].forEach((detune, index) => {
    const osc = context.createOscillator();
    const formantA = makeBiquad(context, 'bandpass', 720, 5);
    const formantB = makeBiquad(context, 'bandpass', index === 0 ? 1180 : 1320, 6);
    const aGain = makeGain(context, 0.6);
    const bGain = makeGain(context, 0.45);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frequency, start);
    osc.detune.setValueAtTime(detune, start);
    osc.connect(formantA);
    osc.connect(formantB);
    formantA.connect(aGain);
    formantB.connect(bGain);
    aGain.connect(mixFilter);
    bGain.connect(mixFilter);
    osc.start(start);
    osc.stop(start + length + Math.max(0.35, length * 0.35));
  });
  connectChain([mixFilter, gain], destination);
  return [];
}

export class SynthEngine {
  constructor(context, options = {}) {
    this.context = context;
    this.destination = options.destination || context.destination;
    this.nodes = this.createMasterChain();
    this.analyser = this.nodes.analyser;
    this.effects = this.createEffects();
    this.buses = this.createInstrumentBuses();
    this.setTempo(options.tempo || 125);
  }

  createMasterChain() {
    const context = this.context;
    const input = context.createGain();
    const gate = context.createGain();
    const dry = context.createGain();
    const drive = context.createGain();
    const shaper = context.createWaveShaper();
    const wet = context.createGain();
    const compressor = context.createDynamicsCompressor();
    const analyser = context.createAnalyser();
    const output = context.createGain();

    input.gain.setValueAtTime(0.78, 0);
    gate.gain.setValueAtTime(1, 0);
    dry.gain.setValueAtTime(1, 0);
    drive.gain.setValueAtTime(1, 0);
    wet.gain.setValueAtTime(0, 0);
    output.gain.setValueAtTime(0.8, 0);

    shaper.curve = makeDistortionCurve(1);
    shaper.oversample = '4x';

    compressor.threshold.setValueAtTime(-16, 0);
    compressor.knee.setValueAtTime(20, 0);
    compressor.ratio.setValueAtTime(5, 0);
    compressor.attack.setValueAtTime(0.004, 0);
    compressor.release.setValueAtTime(0.22, 0);

    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.82;
    analyser.minDecibels = -92;
    analyser.maxDecibels = -8;

    input.connect(gate);
    gate.connect(dry);
    dry.connect(compressor);
    gate.connect(drive);
    drive.connect(shaper);
    shaper.connect(wet);
    wet.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(output);
    output.connect(this.destination);

    return { input, gate, dry, drive, shaper, wet, compressor, analyser, output };
  }

  createEffects() {
    const context = this.context;
    const reverbInput = context.createGain();
    const convolver = context.createConvolver();
    const reverbReturn = context.createGain();
    const delayInput = context.createGain();
    const delay = context.createDelay(2);
    const delayFilter = makeBiquad(context, 'lowpass', 3800, 0.6);
    const delayFeedback = context.createGain();
    const delayReturn = context.createGain();

    convolver.buffer = getImpulseBuffer(context);
    reverbInput.gain.setValueAtTime(1, 0);
    reverbReturn.gain.setValueAtTime(0, 0);
    delayInput.gain.setValueAtTime(1, 0);
    delay.delayTime.setValueAtTime(0.36, 0);
    delayFeedback.gain.setValueAtTime(0.38, 0);
    delayReturn.gain.setValueAtTime(0, 0);

    reverbInput.connect(convolver);
    convolver.connect(reverbReturn);
    reverbReturn.connect(this.nodes.input);
    delayInput.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    delayFilter.connect(delayReturn);
    delayReturn.connect(this.nodes.input);

    return { reverbInput, reverbReturn, delayInput, delay, delayFilter, delayFeedback, delayReturn };
  }

  createInstrumentBuses() {
    const context = this.context;
    const buses = {};

    for (const name of INSTRUMENT_NAMES) {
      const input = context.createGain();
      const level = context.createGain();
      const panner = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : context.createGain();
      const reverbSend = context.createGain();
      const delaySend = context.createGain();

      level.gain.setValueAtTime(1, 0);
      if (panner.pan) panner.pan.setValueAtTime(0, 0);
      reverbSend.gain.setValueAtTime(0, 0);
      delaySend.gain.setValueAtTime(0, 0);

      input.connect(level);
      level.connect(panner);
      panner.connect(this.nodes.input);
      panner.connect(reverbSend);
      panner.connect(delaySend);
      reverbSend.connect(this.effects.reverbInput);
      delaySend.connect(this.effects.delayInput);

      buses[name] = { input, level, panner, reverbSend, delaySend };
    }

    return buses;
  }

  setTempo(tempo) {
    const delayTime = Math.min(2, (60 / tempo / 4) * 3);
    setParam(this.effects.delay.delayTime, delayTime, this.context.currentTime);
  }

  setDistortion(amount, when = this.context.currentTime) {
    const value = clamp(amount, 0, 1);
    const time = safeTime(when);
    setParam(this.nodes.drive.gain, 1 + value * 24, time);
    setParam(this.nodes.wet.gain, value === 0 ? 0 : 0.22 + value * 0.78, time);
    setParam(this.nodes.dry.gain, 1 - value * 0.86, time);
  }

  setGate(open, when = this.context.currentTime) {
    setParam(this.nodes.gate.gain, open ? 1 : 0, when);
  }

  applyMix(mix, when = this.context.currentTime) {
    const time = safeTime(when);
    for (const [instrument, values] of Object.entries(mix || {})) {
      const bus = this.buses[instrument];
      if (!bus) continue;
      if (typeof values.level === 'number') setParam(bus.level.gain, clamp(values.level, 0, 2), time);
      if (typeof values.pan === 'number' && bus.panner.pan) setParam(bus.panner.pan, clamp(values.pan, -1, 1), time);
    }
  }

  applySends(sends, when = this.context.currentTime) {
    const time = safeTime(when);
    for (const [instrument, values] of Object.entries(sends || {})) {
      const bus = this.buses[instrument];
      if (!bus) continue;
      if (typeof values.reverb === 'number') setParam(bus.reverbSend.gain, clamp(values.reverb, 0, 1), time);
      if (typeof values.delay === 'number') setParam(bus.delaySend.gain, clamp(values.delay, 0, 1), time);
    }
  }

  setFx(fx, when = this.context.currentTime) {
    const time = safeTime(when);
    if (typeof fx?.reverb === 'number') setParam(this.effects.reverbReturn.gain, clamp(fx.reverb, 0, 1) * 0.85, time);
    if (typeof fx?.delay === 'number') setParam(this.effects.delayReturn.gain, clamp(fx.delay, 0, 1) * 0.7, time);
  }

  resetMixer(when = this.context.currentTime) {
    const time = safeTime(when);
    for (const bus of Object.values(this.buses)) {
      setParam(bus.level.gain, 1, time);
      if (bus.panner.pan) setParam(bus.panner.pan, 0, time);
      setParam(bus.reverbSend.gain, 0, time);
      setParam(bus.delaySend.gain, 0, time);
    }
    this.setFx({ reverb: 0, delay: 0 }, time);
    this.setDistortion(0, time);
  }

  trigger(instrument, note, time, duration, velocity = 1) {
    const start = safeTime(time);
    const length = Math.max(0.03, Number.isFinite(duration) ? duration : 0.12);
    const bus = this.buses[instrument];
    if (!bus) return [];
    const destination = bus.input;
    const notes = Array.isArray(note) ? note : note ? [note] : [];

    switch (instrument) {
      case 'kick': return playKick(this.context, destination, start, length, velocity);
      case 'snare': return playSnare(this.context, destination, start, length, velocity);
      case 'hat': return playHat(this.context, destination, start, length, velocity);
      case 'openhat': return playOpenHat(this.context, destination, start, length, velocity);
      case 'clap': return playClap(this.context, destination, start, length, velocity);
      case 'rim': return playRim(this.context, destination, start, length, velocity);
      case 'tom': return playTom(this.context, destination, start, length, velocity, notes[0] || 'G2');
      case 'crash': return playCrash(this.context, destination, start, length, velocity);
      case 'ride': return playRide(this.context, destination, start, length, velocity);
      case 'shaker': return playShaker(this.context, destination, start, length, velocity);
      case 'cowbell': return playCowbell(this.context, destination, start, length, velocity);
      default: break;
    }

    const chordVelocity = velocity / Math.max(1, Math.sqrt(notes.length || 1));
    const nodes = [];
    for (const chordNote of notes) {
      switch (instrument) {
        case 'sub': nodes.push(...playSub(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'bass': nodes.push(...playBass(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'acid': nodes.push(...playAcid(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'pluck': nodes.push(...playPluck(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'keys': nodes.push(...playKeys(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'pad': nodes.push(...playPad(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'lead': nodes.push(...playLead(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'horn': nodes.push(...playHorn(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'strings': nodes.push(...playStrings(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'organ': nodes.push(...playOrgan(this.context, destination, chordNote, start, length, chordVelocity)); break;
        case 'choir': nodes.push(...playChoir(this.context, destination, chordNote, start, length, chordVelocity)); break;
        default: break;
      }
    }
    return nodes;
  }
}
