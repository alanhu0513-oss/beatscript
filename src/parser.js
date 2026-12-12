import { tokenize, BeatScriptError } from './lexer.js';

const INSTRUMENT_DEFINITIONS = [
  ['kick', 'Kick', 'Drums', null],
  ['snare', 'Snare', 'Drums', null],
  ['hat', 'Closed Hat', 'Drums', null],
  ['openhat', 'Open Hat', 'Drums', null],
  ['clap', 'Clap', 'Drums', null],
  ['rim', 'Rimshot', 'Drums', null],
  ['tom', 'Tom', 'Drums', null],
  ['crash', 'Crash', 'Drums', null],
  ['ride', 'Ride', 'Drums', null],
  ['shaker', 'Shaker', 'Drums', null],
  ['cowbell', 'Cowbell', 'Drums', null],
  ['sub', 'Sub Bass', 'Bass', 'C1'],
  ['bass', 'Bass', 'Bass', 'C2'],
  ['acid', 'Acid Bass', 'Bass', 'C2'],
  ['pluck', 'Pluck', 'Melodic', 'C4'],
  ['keys', 'Keys', 'Melodic', 'C4'],
  ['pad', 'Pad', 'Melodic', 'C4'],
  ['lead', 'Lead', 'Melodic', 'C4'],
  ['horn', 'Brass', 'Melodic', 'C4'],
  ['strings', 'Strings', 'Melodic', 'C4'],
  ['organ', 'Organ', 'Melodic', 'C3'],
  ['choir', 'Choir', 'Melodic', 'C4'],
];

export const INSTRUMENT_CATALOG = Object.freeze(
  INSTRUMENT_DEFINITIONS.map(([name, label, category, root]) => Object.freeze({ name, label, category, root })),
);

const INSTRUMENTS = new Set(INSTRUMENT_CATALOG.map((instrument) => instrument.name));
const DEFAULT_ROOTS = Object.freeze(
  Object.fromEntries(
    INSTRUMENT_CATALOG
      .filter((instrument) => instrument.root)
      .map((instrument) => [instrument.name, instrument.root]),
  ),
);
const RESERVED = new Set([
  'tempo',
  'let',
  'distort',
  'section',
  'repeat',
  'swing',
  'fx',
  'mix',
  'send',
  'x',
  'X',
  'o',
]);
const HIT_VELOCITY = Object.freeze({ x: 1, X: 1.25, o: 0.5 });
const MAX_BARS = 512;

function describeToken(token) {
  if (token.type === 'NEWLINE') return 'end of line';
  if (token.type === 'EOF') return 'end of file';
  if (token.type === 'NUMBER') return String(token.value);
  return `"${token.value}"`;
}

class Parser {
  constructor(source) {
    this.tokens = tokenize(source);
    this.position = 0;
    this.variables = new Map();
  }

  parseProgram() {
    const statements = [];
    this.skipNewlines();

    while (!this.check('EOF')) {
      statements.push(this.parseStatement(true));
      this.skipNewlines();
    }

    const builder = new ProgramBuilder(this.variables);
    builder.compile(statements);
    return builder.finish();
  }

  parseStatement(isTopLevel) {
    const token = this.current();

    if (token.type !== 'IDENT') {
      throw new BeatScriptError(`Expected a statement, found ${describeToken(token)}`, token.line, token.column);
    }

    switch (token.value) {
      case 'tempo':
        return this.parseTempo();
      case 'let':
        return this.parseLet();
      case 'distort':
        return this.parseDistort();
      case 'swing':
        return this.parseSwing();
      case 'fx':
        return this.parseFx();
      case 'mix':
        return this.parseMix();
      case 'send':
        return this.parseSend();
      case 'section':
        if (!isTopLevel) {
          throw new BeatScriptError('Sections can only be declared at the top level', token.line, token.column);
        }
        return this.parseSection();
      case 'repeat':
        return this.parseRepeat();
      default:
        if (INSTRUMENTS.has(token.value)) {
          return this.parseTrack();
        }
        throw new BeatScriptError(`Unknown statement "${token.value}"`, token.line, token.column);
    }
  }

  parseTempo() {
    const start = this.advance();
    const valueToken = this.readNumber('a tempo value after "tempo"');
    if (valueToken.value < 20 || valueToken.value > 300) {
      throw new BeatScriptError('Tempo must be between 20 and 300 BPM', valueToken.line, valueToken.column);
    }
    this.expectStatementEnd();
    return { type: 'Tempo', value: valueToken.value, line: start.line };
  }

  parseDistort() {
    const start = this.advance();
    const valueToken = this.readNumber('a distortion amount after "distort"');
    if (valueToken.value < 0 || valueToken.value > 1) {
      throw new BeatScriptError('Distortion amount must be between 0.0 and 1.0', valueToken.line, valueToken.column);
    }
    this.expectStatementEnd();
    return { type: 'Distort', value: valueToken.value, line: start.line };
  }

  parseSwing() {
    const start = this.advance();
    const valueToken = this.readNumber('a swing amount after "swing"');
    if (valueToken.value < 0 || valueToken.value > 1) {
      throw new BeatScriptError('Swing must be between 0.0 and 1.0', valueToken.line, valueToken.column);
    }
    this.expectStatementEnd();
    return { type: 'Swing', value: valueToken.value, line: start.line };
  }

  parseFx() {
    const start = this.advance();
    const effectToken = this.current();
    if (effectToken.type !== 'IDENT' || (effectToken.value !== 'reverb' && effectToken.value !== 'delay')) {
      throw new BeatScriptError(
        `Expected "reverb" or "delay" after "fx", found ${describeToken(effectToken)}`,
        effectToken.line,
        effectToken.column,
      );
    }
    this.advance();

    const valueToken = this.readNumber(`a ${effectToken.value} amount`);
    if (valueToken.value < 0 || valueToken.value > 1) {
      throw new BeatScriptError('FX amount must be between 0.0 and 1.0', valueToken.line, valueToken.column);
    }
    this.expectStatementEnd();
    return { type: 'Fx', effect: effectToken.value, value: valueToken.value, line: start.line };
  }

  parseMix() {
    const start = this.advance();
    const instrumentToken = this.readInstrument('after "mix"');
    const parameterToken = this.current();
    if (parameterToken.type !== 'IDENT' || (parameterToken.value !== 'level' && parameterToken.value !== 'pan')) {
      throw new BeatScriptError(
        `Expected "level" or "pan" after "mix ${instrumentToken.value}", found ${describeToken(parameterToken)}`,
        parameterToken.line,
        parameterToken.column,
      );
    }
    this.advance();

    const valueToken = this.readNumber(`a ${parameterToken.value} value`);
    const minimum = parameterToken.value === 'pan' ? -1 : 0;
    const maximum = parameterToken.value === 'pan' ? 1 : 2;
    const label = parameterToken.value === 'pan' ? 'Pan must be between -1.0 and 1.0' : 'Level must be between 0.0 and 2.0';
    if (valueToken.value < minimum || valueToken.value > maximum) {
      throw new BeatScriptError(label, valueToken.line, valueToken.column);
    }
    this.expectStatementEnd();
    return {
      type: 'Mix',
      instrument: instrumentToken.value,
      parameter: parameterToken.value,
      value: valueToken.value,
      line: start.line,
    };
  }

  parseSend() {
    const start = this.advance();
    const instrumentToken = this.readInstrument('after "send"');
    const effectToken = this.current();
    if (effectToken.type !== 'IDENT' || (effectToken.value !== 'reverb' && effectToken.value !== 'delay')) {
      throw new BeatScriptError(
        `Expected "reverb" or "delay" after "send ${instrumentToken.value}", found ${describeToken(effectToken)}`,
        effectToken.line,
        effectToken.column,
      );
    }
    this.advance();

    const valueToken = this.readNumber(`a ${effectToken.value} send`);
    if (valueToken.value < 0 || valueToken.value > 1) {
      throw new BeatScriptError('Send amount must be between 0.0 and 1.0', valueToken.line, valueToken.column);
    }
    this.expectStatementEnd();
    return {
      type: 'Send',
      instrument: instrumentToken.value,
      effect: effectToken.value,
      value: valueToken.value,
      line: start.line,
    };
  }

  parseLet() {
    const start = this.advance();
    const nameToken = this.current();
    if (nameToken.type !== 'IDENT') {
      throw new BeatScriptError(`Expected a variable name after "let", found ${describeToken(nameToken)}`, nameToken.line, nameToken.column);
    }
    if (RESERVED.has(nameToken.value)) {
      throw new BeatScriptError(`"${nameToken.value}" is a reserved word and cannot be used as a variable name`, nameToken.line, nameToken.column);
    }
    if (this.variables.has(nameToken.value)) {
      throw new BeatScriptError(`Variable "${nameToken.value}" is already defined`, nameToken.line, nameToken.column);
    }
    this.advance();

    const equalsToken = this.current();
    if (equalsToken.type !== 'EQUALS') {
      throw new BeatScriptError(`Expected "=" after variable name, found ${describeToken(equalsToken)}`, equalsToken.line, equalsToken.column);
    }
    this.advance();

    const pattern = this.parsePattern();
    this.variables.set(nameToken.value, { pattern, line: start.line });
    return { type: 'Let', name: nameToken.value, pattern, line: start.line };
  }

  parseSection() {
    const start = this.advance();
    const nameToken = this.current();
    if (nameToken.type !== 'IDENT') {
      throw new BeatScriptError(`Expected a section name after "section", found ${describeToken(nameToken)}`, nameToken.line, nameToken.column);
    }
    this.advance();

    const braceToken = this.current();
    if (braceToken.type !== 'LBRACE') {
      throw new BeatScriptError(`Expected "{" after section name, found ${describeToken(braceToken)}`, braceToken.line, braceToken.column);
    }
    this.advance();

    const body = this.parseBlock(start.line, `section "${nameToken.value}"`);
    return { type: 'Section', name: nameToken.value, body, line: start.line };
  }

  parseRepeat() {
    const start = this.advance();
    const countToken = this.current();
    if (countToken.type !== 'NUMBER') {
      throw new BeatScriptError(`Expected a repeat count, found ${describeToken(countToken)}`, countToken.line, countToken.column);
    }
    this.advance();
    if (!Number.isInteger(countToken.value) || countToken.value < 1) {
      throw new BeatScriptError('Repeat count must be a whole number of at least 1', countToken.line, countToken.column);
    }
    if (countToken.value > MAX_BARS) {
      throw new BeatScriptError(`Repeat count cannot exceed ${MAX_BARS}`, countToken.line, countToken.column);
    }

    const braceToken = this.current();
    if (braceToken.type !== 'LBRACE') {
      throw new BeatScriptError(`Expected "{" after repeat count, found ${describeToken(braceToken)}`, braceToken.line, braceToken.column);
    }
    this.advance();

    const body = this.parseBlock(start.line, 'repeat block');
    return { type: 'Repeat', count: countToken.value, body, line: start.line };
  }

  parseTrack() {
    const instrumentToken = this.advance();
    const pattern = this.parsePattern();
    return { type: 'Track', instrument: instrumentToken.value, pattern, line: instrumentToken.line };
  }

  parseBlock(openLine, label) {
    this.skipNewlines();
    const body = [];

    while (!this.check('RBRACE') && !this.check('EOF')) {
      body.push(this.parseStatement(false));
      this.skipNewlines();
    }

    if (!this.check('RBRACE')) {
      throw new BeatScriptError(`Expected "}" to close ${label}`, openLine, 1);
    }
    this.advance();
    return body;
  }

  parsePattern() {
    const firstToken = this.current();
    const items = [];

    while (!this.isPatternEnd(this.current())) {
      const token = this.current();

      if (token.type === 'DOT') {
        items.push({ kind: 'rest', line: token.line });
        this.advance();
        continue;
      }

      if (token.type === 'TILDE') {
        items.push({ kind: 'tie', line: token.line });
        this.advance();
        continue;
      }

      if (token.type === 'LBRACKET') {
        items.push(this.parseChord());
        continue;
      }

      if (token.type === 'NOTE') {
        items.push({ kind: 'note', note: normalizeNote(token.value), line: token.line });
        this.advance();
        continue;
      }

      if (token.type === 'IDENT') {
        if (Object.hasOwn(HIT_VELOCITY, token.value)) {
          items.push({ kind: 'hit', velocity: HIT_VELOCITY[token.value], line: token.line });
        } else {
          items.push({ kind: 'variable', name: token.value, line: token.line });
        }
        this.advance();
        continue;
      }

      throw new BeatScriptError(`Unexpected ${describeToken(token)} in pattern`, token.line, token.column);
    }

    if (items.length === 0) {
      throw new BeatScriptError('Expected a pattern or note', firstToken.line, firstToken.column);
    }

    return { items, line: firstToken.line };
  }

  parseChord() {
    const start = this.advance();
    const notes = [];

    while (!this.check('RBRACKET')) {
      const token = this.current();
      if (token.type === 'EOF' || token.type === 'NEWLINE') {
        throw new BeatScriptError('Expected "]" to close chord', start.line, start.column);
      }
      if (token.type !== 'NOTE') {
        throw new BeatScriptError(`Expected a note inside a chord, found ${describeToken(token)}`, token.line, token.column);
      }
      notes.push(normalizeNote(token.value));
      this.advance();
    }

    if (notes.length === 0) {
      throw new BeatScriptError('A chord must contain at least one note', start.line, start.column);
    }

    this.advance();
    return { kind: 'chord', notes, line: start.line };
  }

  readNumber(description) {
    const token = this.current();
    if (token.type !== 'NUMBER') {
      throw new BeatScriptError(`Expected ${description}, found ${describeToken(token)}`, token.line, token.column);
    }
    this.advance();
    return token;
  }

  readInstrument(context) {
    const token = this.current();
    if (token.type !== 'IDENT' || !INSTRUMENTS.has(token.value)) {
      throw new BeatScriptError(`Expected an instrument name ${context}, found ${describeToken(token)}`, token.line, token.column);
    }
    this.advance();
    return token;
  }

  expectStatementEnd() {
    const token = this.current();
    if (token.type !== 'NEWLINE' && token.type !== 'EOF' && token.type !== 'RBRACE') {
      throw new BeatScriptError(`Unexpected ${describeToken(token)} after statement`, token.line, token.column);
    }
  }

  isPatternEnd(token) {
    return token.type === 'NEWLINE' || token.type === 'RBRACE' || token.type === 'EOF';
  }

  skipNewlines() {
    while (this.check('NEWLINE')) {
      this.advance();
    }
  }

  check(type, value) {
    const token = this.current();
    return token.type === type && (value === undefined || token.value === value);
  }

  current() {
    return this.tokens[this.position];
  }

  advance() {
    const token = this.current();
    this.position += 1;
    return token;
  }
}

class ProgramBuilder {
  constructor(variables) {
    this.variables = variables;
    this.tempo = 125;
    this.currentDistortion = 0;
    this.currentSwing = 0;
    this.currentFx = { reverb: 0, delay: 0 };
    this.currentMix = {};
    this.currentSends = {};
    this.bars = [];
    this.sections = [];
    this.activeSection = null;
    this.pendingBar = null;
  }

  compile(statements) {
    this.compileStatements(statements);
    this.flushPendingBar();
    this.closeActiveSection();
  }

  compileStatements(statements) {
    for (const statement of statements) {
      switch (statement.type) {
        case 'Tempo':
          this.tempo = statement.value;
          break;
        case 'Let':
          break;
        case 'Distort':
          this.flushPendingBar();
          this.currentDistortion = statement.value;
          break;
        case 'Swing':
          this.flushPendingBar();
          this.currentSwing = statement.value;
          break;
        case 'Fx':
          this.flushPendingBar();
          this.currentFx[statement.effect] = statement.value;
          break;
        case 'Mix':
          this.flushPendingBar();
          this.currentMix[statement.instrument] = {
            ...(this.currentMix[statement.instrument] || {}),
            [statement.parameter]: statement.value,
          };
          break;
        case 'Send':
          this.flushPendingBar();
          this.currentSends[statement.instrument] = {
            ...(this.currentSends[statement.instrument] || {}),
            [statement.effect]: statement.value,
          };
          break;
        case 'Track':
          this.addTrack(statement);
          break;
        case 'Repeat':
          this.flushPendingBar();
          for (let index = 0; index < statement.count; index += 1) {
            this.compileStatements(statement.body);
            this.flushPendingBar();
          }
          break;
        case 'Section':
          this.flushPendingBar();
          this.closeActiveSection();
          this.openSection(statement.name, statement.line);
          this.compileStatements(statement.body);
          this.flushPendingBar();
          this.closeActiveSection();
          break;
        default:
          break;
      }
    }
  }

  openSection(name, line) {
    const section = {
      name,
      line,
      startBar: this.bars.length,
      barCount: 0,
      implicit: false,
    };
    this.sections.push(section);
    this.activeSection = section;
  }

  ensureImplicitSection(line) {
    if (this.activeSection) return;
    const section = {
      name: 'Main',
      line,
      startBar: this.bars.length,
      barCount: 0,
      implicit: true,
    };
    this.sections.push(section);
    this.activeSection = section;
  }

  closeActiveSection() {
    if (!this.activeSection) return;
    this.activeSection.barCount = this.bars.length - this.activeSection.startBar;
    this.activeSection = null;
  }

  createPendingBar(line) {
    return {
      tracks: {},
      distortion: this.currentDistortion,
      swing: this.currentSwing,
      fx: { ...this.currentFx },
      mix: cloneState(this.currentMix),
      sends: cloneState(this.currentSends),
      line,
    };
  }

  addTrack(statement) {
    this.ensureImplicitSection(statement.line);
    if (!this.pendingBar) {
      this.pendingBar = this.createPendingBar(statement.line);
    }

    if (this.pendingBar.tracks[statement.instrument]) {
      throw new BeatScriptError(
        `Duplicate "${statement.instrument}" track in the same bar. Use repeat to create another bar.`,
        statement.line,
        1,
      );
    }

    const steps = this.resolvePattern(statement.pattern, []);
    if (steps.length !== 16) {
      throw new BeatScriptError(
        `The ${statement.instrument} pattern must contain exactly 16 steps, but it has ${steps.length}`,
        statement.line,
        1,
      );
    }

    this.pendingBar.tracks[statement.instrument] = applyTies(steps, statement.instrument, statement.line);
  }

  resolvePattern(pattern, stack) {
    const resolved = [];

    for (const item of pattern.items) {
      if (item.kind !== 'variable') {
        resolved.push({ ...item });
        continue;
      }

      const variable = this.variables.get(item.name);
      if (!variable) {
        throw new BeatScriptError(`Undefined variable "${item.name}"`, item.line, 1, 'ReferenceError');
      }
      if (stack.includes(item.name)) {
        throw new BeatScriptError(`Circular variable reference "${item.name}"`, item.line, 1, 'ReferenceError');
      }

      resolved.push(...this.resolvePattern(variable.pattern, [...stack, item.name]));
    }

    return resolved;
  }

  flushPendingBar() {
    if (!this.pendingBar) return;
    const bar = this.pendingBar;
    this.pendingBar = null;

    const section = this.activeSection;
    if (!section) {
      throw new BeatScriptError('Internal sequencer error: a bar has no section', bar.line, 1, 'InternalError');
    }

    if (this.bars.length >= MAX_BARS) {
      throw new BeatScriptError(`Songs are limited to ${MAX_BARS} bars`, bar.line, 1);
    }

    this.bars.push({
      index: this.bars.length,
      sectionName: section.name,
      distortion: bar.distortion,
      swing: bar.swing,
      fx: bar.fx,
      mix: bar.mix,
      sends: bar.sends,
      tracks: bar.tracks,
    });
  }

  finish() {
    if (this.bars.length === 0) {
      throw new BeatScriptError('The song does not contain any instrument tracks', 1, 1);
    }

    const steps = [];

    for (const bar of this.bars) {
      for (let stepInBar = 0; stepInBar < 16; stepInBar += 1) {
        const triggers = [];

        for (const [instrument, pattern] of Object.entries(bar.tracks)) {
          const item = pattern[stepInBar];
          if (item.kind === 'rest' || item.kind === 'tie') continue;

          let notes = [];
          if (item.kind === 'note') {
            notes = [item.note];
          } else if (item.kind === 'chord') {
            notes = [...item.notes];
          } else if (item.kind === 'hit' && DEFAULT_ROOTS[instrument]) {
            notes = [DEFAULT_ROOTS[instrument]];
          }

          triggers.push({
            instrument,
            note: notes[0] || null,
            notes,
            velocity: item.velocity || 1,
            durationSteps: item.durationSteps || 1,
          });
        }

        steps.push({
          index: steps.length,
          barIndex: bar.index,
          sectionName: bar.sectionName,
          stepInBar,
          beat: Math.floor(stepInBar / 4) + 1,
          sixteenth: stepInBar + 1,
          distortion: bar.distortion,
          swing: bar.swing,
          fx: bar.fx,
          mix: bar.mix,
          sends: bar.sends,
          triggers,
        });
      }
    }

    return {
      tempo: this.tempo,
      bars: this.bars,
      sections: this.sections.map((section) => ({
        name: section.name,
        startBar: section.startBar,
        barCount: section.barCount,
      })),
      totalBars: this.bars.length,
      totalSteps: steps.length,
      steps,
      defaultRoots: { ...DEFAULT_ROOTS },
    };
  }
}

function cloneState(state) {
  return Object.fromEntries(
    Object.entries(state).map(([key, value]) => [key, { ...value }]),
  );
}

function applyTies(steps, instrument, line) {
  const melodic = Boolean(DEFAULT_ROOTS[instrument]);
  let previous = null;
  const processed = [];

  for (const step of steps) {
    if (step.kind === 'tie') {
      if (!melodic) {
        throw new BeatScriptError(`Ties are only available on melodic instruments, not "${instrument}"`, step.line || line, 1);
      }
      if (!previous) {
        throw new BeatScriptError('A tie must follow a note or chord on the same track', step.line || line, 1);
      }
      previous.durationSteps += 1;
      processed.push({ kind: 'tie', line: step.line });
      continue;
    }

    const item = { ...step, durationSteps: 1 };
    if (item.kind === 'note' || item.kind === 'chord') {
      previous = item;
    } else {
      previous = null;
    }
    processed.push(item);
  }

  return processed;
}

function normalizeNote(note) {
  const pitch = note[0].toUpperCase();
  let index = 1;
  let accidental = '';
  if (note[index] === '#' || note[index] === 'b') {
    accidental = note[index];
    index += 1;
  }
  return `${pitch}${accidental}${note.slice(index)}`;
}

export function parseProgram(source) {
  return new Parser(source).parseProgram();
}

export { Parser, INSTRUMENTS, RESERVED, DEFAULT_ROOTS };
