import { parseProgram, INSTRUMENT_CATALOG } from './parser.js';
import { SynthEngine } from './synth.js';
import { Scheduler } from './scheduler.js';
import { Visualizer } from './visualizer.js';
import { exportWav, downloadWav } from './exporter.js';
import { buildMidiFile, downloadMidi } from './midi.js';
import { MidiInput } from './midi-input.js';
import { PRESETS } from './presets.js';


const STORAGE_KEY = 'beatscript:draft:v1';
const element = (id) => document.getElementById(id);

function downloadText(text, fileName, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function encodeShareCode(code) {
  const bytes = new TextEncoder().encode(code);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeShareCode(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function readSharedCode() {
  if (!location.hash.startsWith('#s=')) return null;
  try {
    return decodeShareCode(location.hash.slice(3));
  } catch {
    return null;
  }
}

function padNumber(value) {
  return String(value).padStart(2, '0');
}

function prettyName(value) {
  return value.replace(/_/g, ' ');
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'beatscript';
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

class BeatScriptStudio {
  constructor() {
    this.el = {
      presetSelect: element('presetSelect'),
      patchList: element('patchList'),
      patchCount: element('patchCount'),
      codeEditor: element('codeEditor'),
      lineNumbers: element('lineNumbers'),
      lineCount: element('lineCount'),
      errorBanner: element('errorBanner'),
      errorMessage: element('errorMessage'),
      errorKicker: document.querySelector('.error-kicker'),
      dismissError: element('dismissError'),
      consoleBar: element('consoleBar'),
      statusText: element('statusText'),
      statusMeta: element('statusMeta'),
      engineStatus: element('engineStatus'),
      playBtn: element('playBtn'),
      stopBtn: element('stopBtn'),
      exportBtn: element('exportBtn'),
      exportMidiBtn: element('exportMidiBtn'),
      midiBtn: element('midiBtn'),
      midiCaptureBtn: element('midiCaptureBtn'),
      openFileBtn: element('openFileBtn'),
      saveFileBtn: element('saveFileBtn'),
      shareBtn: element('shareBtn'),
      fileInput: element('fileInput'),
      visualizer: element('visualizer'),
      sectionReadout: element('sectionReadout'),
      barReadout: element('barReadout'),
      beatReadout: element('beatReadout'),
      stepReadout: element('stepReadout'),
      progressFill: element('progressFill'),
      tempoBadge: element('tempoBadge'),
      fileName: document.querySelector('.file-name'),
      editorFrame: document.querySelector('.editor-frame'),
    };

    this.audioContext = null;
    this.synth = null;
    this.scheduler = null;
    this.visualizer = new Visualizer(this.el.visualizer);
    this.program = null;
    this.rendering = false;
    this.currentPresetId = PRESETS[0].id;
    this.livePatch = 'keys';
    this.lastEditorValue = '';
    this.undoStack = [];
    this.redoStack = [];
    this.midiCapture = null;
    this.midiInput = new MidiInput({
      onNoteOn: (event) => this.handleMidiNoteOn(event),
      onNoteOff: (event) => this.handleMidiNoteOff(event),
      onStateChange: (state) => this.handleMidiState(state),
    });

    this.populatePatchBank();
    this.populatePresets();
    this.bindEvents();
    this.visualizer.start();
    this.restoreSession();
    this.transportLoop = this.transportLoop.bind(this);
    requestAnimationFrame(this.transportLoop);
  }

  populatePatchBank() {
    this.el.patchCount.textContent = `${INSTRUMENT_CATALOG.length} instruments`;
    const fragment = document.createDocumentFragment();

    for (const instrument of INSTRUMENT_CATALOG) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'patch-chip';
      button.dataset.category = instrument.category.toLowerCase();
      button.dataset.name = instrument.name;
      button.textContent = instrument.name;
      button.title = `${instrument.label}${instrument.root ? ` · default ${instrument.root}` : ''} — click to insert`;
      button.setAttribute('aria-label', `Insert ${instrument.label} patch`);
      button.addEventListener('click', () => {
        this.setLivePatch(instrument.name);
        this.insertPatch(instrument.name);
      });
      fragment.appendChild(button);
    }

    this.el.patchList.replaceChildren(fragment);
    this.updateLivePatchUI();
  }

  setLivePatch(name) {
    if (!INSTRUMENT_CATALOG.some((instrument) => instrument.name === name)) return;
    this.livePatch = name;
    this.updateLivePatchUI();
  }

  updateLivePatchUI() {
    for (const chip of this.el.patchList.querySelectorAll('.patch-chip')) {
      const active = chip.dataset.name === this.livePatch;
      chip.classList.toggle('is-live', active);
      chip.setAttribute('aria-pressed', String(active));
    }

    const instrument = INSTRUMENT_CATALOG.find((item) => item.name === this.livePatch);
    if (this.el.midiBtn) {
      this.el.midiBtn.title = `Audition incoming MIDI notes with ${instrument ? instrument.label : this.livePatch}`;
    }
  }

  insertPatch(name) {
    const editor = this.el.codeEditor;
    editor.setRangeText(`${name} `, editor.selectionStart, editor.selectionEnd, 'end');
    editor.focus();
    this.handleEditorInput();
  }

  populatePresets() {
    const custom = document.createElement('option');
    custom.value = '';
    custom.textContent = 'Custom / Draft';
    custom.disabled = true;
    this.el.presetSelect.appendChild(custom);

    for (const preset of PRESETS) {
      const option = document.createElement('option');
      option.value = preset.id;
      option.textContent = preset.name;
      this.el.presetSelect.appendChild(option);
    }
  }

  bindEvents() {
    this.el.presetSelect.addEventListener('change', () => {
      this.loadPreset(this.el.presetSelect.value);
    });
    this.el.playBtn.addEventListener('click', () => {
      this.play();
    });
    this.el.stopBtn.addEventListener('click', () => {
      this.stop();
    });
    this.el.exportBtn.addEventListener('click', () => {
      this.exportSong();
    });
    this.el.exportMidiBtn.addEventListener('click', () => {
      this.exportMidiSong();
    });
    this.el.midiBtn.addEventListener('click', () => {
      this.toggleMidiInput();
    });
    this.el.midiCaptureBtn.addEventListener('click', () => {
      this.toggleMidiCapture();
    });
    this.el.openFileBtn.addEventListener('click', () => {
      this.openFilePicker();
    });
    this.el.saveFileBtn.addEventListener('click', () => {
      this.saveFile();
    });
    this.el.shareBtn.addEventListener('click', () => {
      this.shareSong();
    });
    this.el.fileInput.addEventListener('change', () => {
      const [file] = this.el.fileInput.files;
      if (file) this.loadFile(file);
    });
    this.el.dismissError.addEventListener('click', () => {
      this.hideError();
      this.setStatus('ERROR DISMISSED', 'EDIT OR PLAY');
    });
    this.el.codeEditor.addEventListener('input', () => {
      this.handleEditorInput();
    });
    this.el.codeEditor.addEventListener('scroll', () => {
      this.el.lineNumbers.scrollTop = this.el.codeEditor.scrollTop;
    });
    this.el.codeEditor.addEventListener('keydown', (event) => {
      this.handleEditorKeydown(event);
    });
    window.addEventListener('pagehide', () => {
      if (this.midiInput) this.midiInput.disable();
      if (this.audioContext && this.audioContext.state !== 'closed') {
        this.audioContext.close();
      }
    });
  }

  restoreSession() {
    const shared = readSharedCode();
    if (shared) {
      this.loadCode(shared, 'shared-song.bs', '', 'SHARED SONG', { preserveHash: true });
      return;
    }

    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch {
      draft = null;
    }

    if (draft && typeof draft.code === 'string' && draft.code.trim()) {
      this.loadCode(
        draft.code,
        draft.fileName || 'draft.bs',
        draft.presetId || '',
        'LOCAL DRAFT',
      );
      return;
    }

    this.loadPreset(PRESETS[0].id);
  }

  loadCode(code, fileName, presetId, label, options = {}) {
    this.cancelMidiCapture();
    this.stopPlayback();
    if (!options.preserveHash) this.clearShareHash();

    this.currentPresetId = presetId || null;
    this.el.presetSelect.value = presetId || '';
    this.el.fileName.textContent = fileName;
    this.setEditorValue(code, { resetHistory: true });
    this.hideError();

    try {
      const program = parseProgram(code);
      this.program = program;
      this.setExportEnabled(true);
      this.el.tempoBadge.textContent = `${program.tempo} BPM`;
      this.setStatus(`READY · ${label}`, `${program.tempo} BPM · ${program.totalBars} BARS`);
      this.resetReadouts();
    } catch (error) {
      this.program = null;
      this.setExportEnabled(false);
      this.showError(error);
    }

    this.persistDraft();
  }

  loadPreset(id) {
    const preset = PRESETS.find((item) => item.id === id);
    if (!preset) return;
    this.loadCode(preset.code, preset.file, preset.id, preset.name);
  }

  setEditorValue(value, options = {}) {
    const editor = this.el.codeEditor;
    editor.value = value;
    editor.scrollTop = options.scrollTop ?? 0;
    editor.scrollLeft = 0;
    this.lastEditorValue = value;

    if (options.resetHistory) {
      this.undoStack = [value];
      this.redoStack = [];
    }

    this.updateLineNumbers();
  }

  handleEditorInput() {
    const value = this.el.codeEditor.value;
    if (this.lastEditorValue !== value) {
      this.undoStack.push(this.lastEditorValue);
      if (this.undoStack.length > 120) this.undoStack.shift();
      this.redoStack.length = 0;
      this.lastEditorValue = value;
    }

    this.updateLineNumbers();
    this.hideError();
    this.clearShareHash();
    this.persistDraft();
    const lines = value.split('\n').length;
    this.el.statusText.textContent = 'SCRIPT MODIFIED';
    this.el.statusMeta.textContent = `${lines} LINES · PRESS PLAY`;
  }

  restoreEditorValue(value) {
    this.el.codeEditor.value = value;
    this.lastEditorValue = value;
    this.updateLineNumbers();
    this.hideError();
    this.clearShareHash();
    this.persistDraft();
  }

  undo() {
    if (!this.undoStack.length) return;
    const previous = this.undoStack.pop();
    this.redoStack.push(this.el.codeEditor.value);
    this.restoreEditorValue(previous);
    this.setStatus('UNDO', 'CMD/CTRL+SHIFT+Z TO REDO');
  }

  redo() {
    if (!this.redoStack.length) return;
    const next = this.redoStack.pop();
    this.undoStack.push(this.el.codeEditor.value);
    this.restoreEditorValue(next);
    this.setStatus('REDO', 'CMD/CTRL+Z TO UNDO');
  }

  handleEditorKeydown(event) {
    const modifier = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();

    if (modifier && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) this.redo();
      else this.undo();
      return;
    }

    if (modifier && key === 'y') {
      event.preventDefault();
      this.redo();
      return;
    }

    if (modifier && key === 's') {
      event.preventDefault();
      this.saveFile();
      return;
    }

    if (modifier && key === 'o') {
      event.preventDefault();
      this.openFilePicker();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      this.applyIndentation(event.shiftKey);
      return;
    }

    if (event.key === 'Enter' && modifier) {
      event.preventDefault();
      this.play();
    }
  }

  persistDraft() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        code: this.el.codeEditor.value,
        fileName: this.el.fileName.textContent,
        presetId: this.currentPresetId,
        savedAt: Date.now(),
      }));
    } catch {}
  }

  clearShareHash() {
    if (!location.hash.startsWith('#s=')) return;
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }

  saveFile() {
    const code = this.el.codeEditor.value;
    if (!code.trim()) {
      this.setStatus('NOTHING TO SAVE', 'SCRIPT IS EMPTY');
      return;
    }

    const current = this.el.fileName.textContent;
    const base = slugify(current.replace(/\.bs$/i, '') || 'beatscript');
    const fileName = `${base}.bs`;
    downloadText(code, fileName, 'text/plain;charset=utf-8');
    this.setStatus(`SAVED · ${fileName}`, `${code.split('\n').length} LINES`);
  }

  openFilePicker() {
    this.el.fileInput.value = '';
    this.el.fileInput.click();
  }

  async loadFile(file) {
    try {
      const code = await file.text();
      this.loadCode(code, file.name, '', `FILE · ${file.name}`);
      this.setStatus(`LOADED · ${file.name}`, `${code.split('\n').length} LINES`);
    } catch (error) {
      this.showError(error);
    }
  }

  async shareSong() {
    const code = this.el.codeEditor.value;
    if (!code.trim()) {
      this.setStatus('NOTHING TO SHARE', 'SCRIPT IS EMPTY');
      return;
    }

    const url = `${location.origin}${location.pathname}#s=${encodeShareCode(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      this.setStatus('SHARE LINK COPIED', `${code.length} CHARS · EMBEDDED`);
    } catch {
      window.prompt('Copy this share link:', url);
    }
  }

  applyIndentation(dedent) {
    const editor = this.el.codeEditor;
    const value = editor.value;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const nextBreak = value.indexOf('\n', end);
    const lineEnd = nextBreak === -1 ? value.length : nextBreak;
    const block = value.slice(lineStart, lineEnd);

    if (start === end && !dedent) {
      editor.setRangeText('  ', start, end, 'end');
      this.handleEditorInput();
      return;
    }

    const updated = block
      .split('\n')
      .map((line) => {
        if (!dedent) return `  ${line}`;
        if (line.startsWith('  ')) return line.slice(2);
        if (line.startsWith(' ')) return line.slice(1);
        return line;
      })
      .join('\n');

    if (updated === block) return;

    editor.setRangeText(updated, lineStart, lineEnd, 'select');
    editor.selectionStart = lineStart;
    editor.selectionEnd = lineStart + updated.length;
    this.handleEditorInput();
  }

  updateLineNumbers(errorLine = null) {
    const lines = this.el.codeEditor.value.split('\n');
    const fragment = document.createDocumentFragment();

    lines.forEach((line, index) => {
      const number = index + 1;
      const span = document.createElement('span');
      span.textContent = padNumber(number);
      if (errorLine === number) {
        span.className = 'error-line';
      }
      fragment.appendChild(span);
    });

    this.el.lineNumbers.replaceChildren(fragment);
    this.el.lineNumbers.scrollTop = this.el.codeEditor.scrollTop;
    this.el.lineCount.textContent = `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`;
  }

  async ensureAudio() {
    if (!this.audioContext || this.audioContext.state === 'closed') {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        throw new Error('Web Audio API is not supported in this browser');
      }
      this.audioContext = new AudioContextClass({ latencyHint: 'interactive' });
      this.synth = new SynthEngine(this.audioContext);
      this.scheduler = new Scheduler({
        context: this.audioContext,
        synth: this.synth,
      });
      this.visualizer.setAnalyser(this.synth.analyser);
    }

    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    this.el.engineStatus.textContent = 'Engine ready';
    return this.audioContext;
  }

  compileEditor() {
    try {
      const program = parseProgram(this.el.codeEditor.value);
      this.program = program;
      this.hideError();
      return program;
    } catch (error) {
      this.program = null;
      this.setExportEnabled(false);
      throw error;
    }
  }

  setExportEnabled(enabled) {
    this.el.exportBtn.disabled = !enabled;
    this.el.exportMidiBtn.disabled = !enabled;
  }

  getExportBaseName() {
    const selected = this.el.presetSelect.options[this.el.presetSelect.selectedIndex];
    const selectedLabel = selected && selected.value ? selected.textContent : '';
    const fileLabel = this.el.fileName.textContent.replace(/\.[^.]+$/, '');
    return `beatscript-${slugify(selectedLabel || fileLabel || 'song')}`;
  }

  async toggleMidiInput() {
    if (this.midiInput.enabled) {
      this.cancelMidiCapture();
      this.midiInput.disable();
      this.setStatus('MIDI INPUT OFF', 'DEVICES DISCONNECTED');
      return;
    }

    try {
      const inputs = await this.midiInput.enable();
      this.setStatus(
        'MIDI INPUT READY',
        inputs.length ? `${inputs.length} DEVICE${inputs.length === 1 ? '' : 'S'} CONNECTED` : 'NO DEVICES FOUND',
      );
    } catch (error) {
      this.setStatus('MIDI UNAVAILABLE', error.message.toUpperCase());
    }
  }

  handleMidiState({ enabled, devices, names = [] }) {
    this.el.midiBtn.classList.toggle('is-on', enabled);
    this.el.midiBtn.textContent = enabled ? `MIDI in: ${devices}` : 'MIDI in: off';
    this.el.midiCaptureBtn.disabled = !enabled || devices === 0;

    if (enabled && devices > 0) {
      this.el.midiBtn.title = `Live MIDI: ${names.join(', ')}`;
    } else {
      this.el.midiBtn.title = 'Enable Web MIDI input';
      this.cancelMidiCapture();
    }
  }

  async handleMidiNoteOn(event) {
    const instrument = INSTRUMENT_CATALOG.find((item) => item.name === this.livePatch);
    const isDrum = instrument ? instrument.root === null : false;
    this.captureMidiNote(event, isDrum);

    try {
      const context = await this.ensureAudio();
      this.synth.trigger(
        this.livePatch,
        isDrum ? null : event.name,
        context.currentTime + 0.01,
        isDrum ? 0.2 : 1.4,
        Math.max(0.05, event.velocity) * 0.9,
      );
    } catch (error) {
      this.setStatus('MIDI AUDIO BLOCKED', error.message.toUpperCase());
    }
  }

  handleMidiNoteOff() {
    return undefined;
  }

  toggleMidiCapture() {
    if (this.midiCapture) {
      this.finishMidiCapture(false);
      return;
    }

    if (!this.midiInput.enabled || this.midiInput.inputs.length === 0) {
      this.setStatus('MIDI CAPTURE NEEDS INPUT', 'CONNECT A MIDI DEVICE');
      return;
    }

    this.midiCapture = {
      startedAt: null,
      stepMs: 0,
      notes: new Map(),
      timer: null,
    };
    this.el.midiCaptureBtn.textContent = 'Stop';
    this.el.midiCaptureBtn.classList.add('is-armed');
    this.setStatus('MIDI CAPTURE ARMED', `PLAY 16 STEPS · ${this.livePatch.toUpperCase()}`);
  }

  captureMidiNote(event, isDrum) {
    const capture = this.midiCapture;
    if (!capture) return;

    const now = performance.now();
    if (capture.startedAt === null) {
      let tempo = 120;
      try {
        tempo = parseProgram(this.el.codeEditor.value).tempo;
      } catch {
        tempo = 120;
      }

      capture.startedAt = now;
      capture.stepMs = 60000 / tempo / 4;
      capture.timer = setTimeout(
        () => this.finishMidiCapture(true),
        capture.stepMs * 16 + 150,
      );
    }

    const step = Math.min(15, Math.max(0, Math.round((now - capture.startedAt) / capture.stepMs)));
    if (!capture.notes.has(step)) capture.notes.set(step, new Set());
    capture.notes.get(step).add(isDrum ? 'x' : event.name);
    this.el.midiCaptureBtn.textContent = `Stop · ${capture.notes.size}/16`;
  }

  cancelMidiCapture() {
    if (!this.midiCapture) return;
    clearTimeout(this.midiCapture.timer);
    this.midiCapture = null;
    this.el.midiCaptureBtn.textContent = 'Capture';
    this.el.midiCaptureBtn.classList.remove('is-armed');
  }

  finishMidiCapture(auto = false) {
    const capture = this.midiCapture;
    if (!capture) return;

    clearTimeout(capture.timer);
    this.midiCapture = null;
    this.el.midiCaptureBtn.textContent = 'Capture';
    this.el.midiCaptureBtn.classList.remove('is-armed');

    if (capture.startedAt === null || capture.notes.size === 0) {
      this.setStatus('MIDI CAPTURE EMPTY', auto ? 'NO NOTES RECEIVED' : 'CAPTURE CANCELLED');
      return;
    }

    const instrument = INSTRUMENT_CATALOG.find((item) => item.name === this.livePatch);
    const isDrum = instrument ? instrument.root === null : false;
    const tokens = Array.from({ length: 16 }, (_, step) => {
      const notes = capture.notes.get(step);
      if (!notes || notes.size === 0) return '.';
      if (isDrum) return 'x';
      return notes.size > 1 ? `[${[...notes].join(' ')}]` : [...notes][0];
    });

    let section = 'MIDI_Capture';
    let suffix = 2;
    while (new RegExp(`\\bsection\\s+${section}\\b`).test(this.el.codeEditor.value)) {
      section = `MIDI_Capture_${suffix++}`;
    }

    const previous = this.el.codeEditor.value;
    const addition = `\n\nsection ${section} {\n  ${this.livePatch} ${tokens.join(' ')}\n}\n`;
    this.el.codeEditor.value = `${previous.replace(/\s*$/, '')}${addition}`;
    this.handleEditorInput();
    this.el.codeEditor.scrollTop = this.el.codeEditor.scrollHeight;
    this.setStatus(
      `MIDI CAPTURED · ${capture.notes.size}/16 STEPS`,
      `${this.livePatch.toUpperCase()} · ${section}`,
    );
  }

  async play() {
    if (this.rendering) return;

    let program;
    try {
      program = this.compileEditor();
    } catch (error) {
      this.stopPlayback();
      this.showError(error);
      return;
    }

    try {
      await this.ensureAudio();
      this.scheduler.start(program);
      this.el.playBtn.classList.add('active');
      this.el.stopBtn.disabled = false;
      this.setExportEnabled(true);
      this.el.engineStatus.textContent = 'Engine live';
      this.el.tempoBadge.textContent = `${program.tempo} BPM`;
      this.setStatus('PLAYING · LOOP', `${program.tempo} BPM · ${program.totalBars} BARS`);
      document.body.classList.add('is-playing');
    } catch (error) {
      this.stopPlayback();
      this.showError(error);
    }
  }

  stop() {
    this.stopPlayback();
    this.setStatus('TRANSPORT STOPPED', this.program ? `${this.program.tempo} BPM · ${this.program.totalBars} BARS` : 'NO PROGRAM');
  }

  stopPlayback() {
    if (this.scheduler) {
      this.scheduler.stop({ notify: false });
    }
    this.el.playBtn.classList.remove('active');
    this.el.stopBtn.disabled = true;
    this.el.engineStatus.textContent = this.audioContext ? 'Engine ready' : 'Engine idle';
    document.body.classList.remove('is-playing');
    this.resetReadouts();
  }

  resetReadouts() {
    this.el.sectionReadout.textContent = 'Standby';
    this.el.barReadout.textContent = `-- / ${this.program ? padNumber(this.program.totalBars) : '--'}`;
    this.el.beatReadout.textContent = '--';
    this.el.stepReadout.textContent = '--';
    this.el.progressFill.style.width = '0%';
  }

  exportMidiSong() {
    let program;
    try {
      program = this.compileEditor();
    } catch (error) {
      this.showError(error);
      return;
    }

    try {
      const fileName = `${this.getExportBaseName()}.mid`;
      const result = buildMidiFile(program, { fileName });
      downloadMidi(result.blob, result.fileName);
      this.setStatus(
        `EXPORTED · ${result.fileName}`,
        `${result.trackCount} TRACKS · ${formatBytes(result.blob.size)}`,
      );
    } catch (error) {
      this.showError(error);
      this.setStatus('MIDI EXPORT FAILED', 'CHECK THE MESSAGE ABOVE');
    }
  }

  async exportSong() {
    if (this.rendering) return;

    let program;
    try {
      program = this.compileEditor();
    } catch (error) {
      this.showError(error);
      return;
    }

    this.stopPlayback();
    this.rendering = true;
    this.el.playBtn.disabled = true;
    this.el.stopBtn.disabled = true;
    this.setExportEnabled(false);
    this.el.engineStatus.textContent = 'Rendering';
    this.hideError();
    this.el.progressFill.style.width = '0%';
    this.setStatus('RENDERING OFFLINE MIX', '0% · 44.1 KHZ');

    const fileName = `${this.getExportBaseName()}.wav`;

    try {
      const result = await exportWav(program, {
        fileName,
        sampleRate: 44100,
        onProgress: (progress) => {
          const percentage = Math.round(progress * 100);
          this.el.progressFill.style.width = `${percentage}%`;
          this.setStatus(
            progress < 0.85 ? 'RENDERING OFFLINE MIX' : 'ENCODING WAV',
            `${percentage}% · 44.1 KHZ`,
          );
        },
      });

      downloadWav(result.blob, result.fileName);
      this.el.progressFill.style.width = '0%';
      this.el.engineStatus.textContent = this.audioContext ? 'Engine ready' : 'Engine idle';
      this.setStatus(
        `EXPORTED · ${result.fileName}`,
        `${formatDuration(result.duration)} · ${formatBytes(result.blob.size)}`,
      );
    } catch (error) {
      this.el.engineStatus.textContent = this.audioContext ? 'Engine ready' : 'Engine idle';
      this.showError(error);
      this.setStatus('EXPORT FAILED', 'CHECK THE MESSAGE ABOVE');
    } finally {
      this.rendering = false;
      this.el.playBtn.disabled = false;
      this.el.stopBtn.disabled = true;
      this.setExportEnabled(true);
    }
  }

  showError(error) {
    const line = Number.isFinite(error.line) ? error.line : null;
    const message = error.message || 'An unknown error occurred';
    const isLanguageError = line !== null && (error.name === 'SyntaxError' || error.name === 'ReferenceError');

    this.el.errorMessage.textContent = line ? `Line ${line}: ${message}` : message;
    this.el.errorKicker.textContent = isLanguageError ? 'Compile error' : 'Audio error';
    this.el.errorBanner.hidden = false;
    this.el.consoleBar.classList.add('is-error');
    this.el.editorFrame.classList.add('has-error');
    this.el.statusText.textContent = line ? 'COMPILE FAILED' : 'AUDIO ERROR';
    this.el.statusMeta.textContent = line ? `LINE ${line}` : 'TRANSPORT';
    this.updateLineNumbers(line);

    if (line) {
      const target = Math.max(0, (line - 1) * 22 - this.el.codeEditor.clientHeight / 2);
      this.el.codeEditor.scrollTop = target;
      this.el.lineNumbers.scrollTop = target;
    }
  }

  hideError() {
    this.el.errorBanner.hidden = true;
    this.el.consoleBar.classList.remove('is-error');
    this.el.editorFrame.classList.remove('has-error');
    if (this.el.lineNumbers.querySelector('.error-line')) {
      this.updateLineNumbers();
    }
  }

  setStatus(text, meta) {
    this.el.statusText.textContent = text;
    this.el.statusMeta.textContent = meta;
  }

  transportLoop() {
    const playhead = this.scheduler ? this.scheduler.getPlayhead() : null;

    if (playhead) {
      this.el.sectionReadout.textContent = prettyName(playhead.sectionName);
      this.el.barReadout.textContent = `${padNumber(playhead.barNumber)} / ${padNumber(playhead.totalBars)}`;
      this.el.beatReadout.textContent = String(playhead.beat);
      this.el.stepReadout.textContent = padNumber(playhead.sixteenth);
      this.el.progressFill.style.width = `${Math.min(100, playhead.progress * 100)}%`;
    }

    requestAnimationFrame(this.transportLoop);
  }
}

new BeatScriptStudio();
