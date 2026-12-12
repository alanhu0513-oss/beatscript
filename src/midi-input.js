const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function midiNoteName(note) {
  const pitch = NOTE_NAMES[((note % 12) + 12) % 12];
  const octave = Math.floor(note / 12) - 1;
  return `${pitch}${octave}`;
}

export class MidiInput {
  constructor(options = {}) {
    this.onNoteOn = options.onNoteOn || (() => {});
    this.onNoteOff = options.onNoteOff || (() => {});
    this.onStateChange = options.onStateChange || (() => {});
    this.access = null;
    this.inputs = [];
    this.enabled = false;
  }

  async enable() {
    if (this.enabled) return this.inputs;
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      throw new Error('Web MIDI is not supported in this browser');
    }

    this.access = await navigator.requestMIDIAccess({ sysex: false });
    this.access.onstatechange = () => this.refresh();
    this.enabled = true;
    this.refresh();
    return this.inputs;
  }

  disable() {
    for (const input of this.inputs) {
      input.onmidimessage = null;
    }
    this.inputs = [];
    this.enabled = false;
    if (this.access) this.access.onstatechange = null;
    this.access = null;
    this.onStateChange({ enabled: false, devices: 0 });
  }

  refresh() {
    if (!this.access) return;
    const inputs = [...this.access.inputs.values()];

    for (const input of inputs) {
      input.onmidimessage = (event) => this.handleMessage(event);
    }

    this.inputs = inputs;
    this.onStateChange({ enabled: true, devices: inputs.length, names: inputs.map((input) => input.name) });
  }

  handleMessage(event) {
    const data = event.data;
    if (!data || data.length < 3) return;

    const command = data[0] & 0xf0;
    const channel = data[0] & 0x0f;
    const note = data[1];
    const velocity = data[2] / 127;

    if (command === 0x90 && velocity > 0) {
      this.onNoteOn({ note, name: midiNoteName(note), velocity, channel });
    } else if (command === 0x80 || command === 0x90) {
      this.onNoteOff({ note, name: midiNoteName(note), velocity: 0, channel });
    }
  }
}
