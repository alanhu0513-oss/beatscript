# BeatScript

BeatScript is a zero-dependency music programming language and studio that runs entirely in the browser. Write compact 16-step patterns, hear them through a 22-voice Web Audio synth, and export the result as WAV or MIDI.

[![CI](https://github.com/alanhu0513-oss/beatscript/actions/workflows/ci.yml/badge.svg)](https://github.com/alanhu0513-oss/beatscript/actions/workflows/ci.yml)

**Live studio:** https://alanhu0513-oss.github.io/beatscript/  
**Source:** https://github.com/alanhu0513-oss/beatscript

![BeatScript studio](docs/screenshots/studio-desktop.png)

## What It Does

- Compiles a small, purpose-built language into a deterministic song program.
- Plays the song live with lookahead scheduling, per-bar automation, swing, reverb, delay, and 22 instruments.
- Exports 44.1 kHz, 16-bit stereo WAV renders and Standard MIDI Files.
- Accepts live Web MIDI notes and quantizes them into editable 16-step patterns.
- Saves drafts automatically, supports undo/redo, downloads `.bs` files, and shares songs in the URL.
- Ships six complete presets and a responsive patch bank.
- Has no runtime dependencies, no build step, and no backend.

## Try It

```bash
npm run serve
```

Open `http://127.0.0.1:4173/`. A modern browser with Web Audio is required. Web MIDI input works in browsers that expose the Web MIDI API, such as Chrome and Edge.

The hosted version is at https://alanhu0513-oss.github.io/beatscript/.

## A Complete Song

```text
tempo 120
swing 0.12
fx reverb 0.18
send lead reverb 0.3

section A {
  kick x...x...x...x...
  snare ....x.......x...
  hat x.x.x.x.x.x.x.x.
  bass C2 . C2 . Eb2 . G2 . C2 . C2 . Bb1 . G1 .
  lead [C4 Eb4 G4] ~ ~ ~ Bb3 . . . C4 . . . G3 . . .
}
```

Each track line contains exactly 16 steps. Uppercase `X` accents a hit, lowercase `o` is a ghost hit, `.` is a rest, and `~` extends the previous melodic note or chord. Chords use brackets.

## Feature Tour

### Language

- `tempo`, `swing`, `distort`, `fx reverb`, `fx delay`
- `mix <instrument> level|pan`, `send <instrument> reverb|delay`
- `let` patterns, `section` blocks, `repeat` blocks
- 22 instruments across drums, bass, and melodic voices
- Note names, chords, accents, ghost hits, ties, signed automation values
- Per-bar state snapshots and exact source-line errors

See the [language specification](docs/language.md).

### Studio

- Live transport with playhead, section, bar, beat, and step readouts
- Patch bank that also selects the live MIDI audition instrument
- Six presets covering trap, minimal techno, synthwave, warehouse techno, soul, and cinematic music
- WAV and MIDI export
- MIDI input, chord capture, and quantized 16-step recording
- Local draft recovery, undo/redo, file open/save, and shareable URLs
- Keyboard shortcuts: `Cmd/Ctrl+Enter` play, `Cmd/Ctrl+Z` undo, `Cmd/Ctrl+Shift+Z` redo, `Cmd/Ctrl+S` save, `Cmd/Ctrl+O` open

### Export

- WAV: 44.1 kHz, 16-bit stereo, with automation, swing, effects, and a reverb tail
- MIDI: format 1, 480 PPQ, tempo and section metadata, General MIDI programs, drum channel 10, swing-quantized timing

## Architecture

```mermaid
flowchart LR
  Source[BeatScript source] --> Lexer
  Lexer --> Parser
  Parser --> Program[Song program]
  Program --> Scheduler
  Program --> Exporter
  Program --> MIDI[MIDI builder]
  Scheduler --> Synth
  Exporter --> Synth
  Synth --> Speakers[Web Audio output]
  Exporter --> WAV[WAV file]
  MIDI --> MIDIFile[MIDI file]
  UI[Studio UI] --> Scheduler
  UI --> Exporter
  UI --> MIDI
  MIDIIn[Web MIDI input] --> UI
```

The compiler produces a flat list of steps with resolved triggers, section metadata, and snapshots of mixer and effects state. The live scheduler and offline exporter consume the same program, which keeps playback and export behavior aligned.

Read the [architecture notes](docs/architecture.md) for module boundaries and design decisions.

## Testing And Evidence

```bash
npm test          # compiler, MIDI, MIDI input, scheduler
npm run test:e2e  # real browser workflows, downloads, MIDI capture, responsive checks
npm run benchmark # regenerates docs/performance.md
npm run screenshots
npm run demo
```

- 12 unit tests cover presets, language semantics, error lines, MIDI encoding, MIDI input, and swing timing.
- The browser suite verifies export downloads, undo/redo, save/share/draft recovery, mocked Web MIDI capture, playback after capture, and responsive overflow.
- The [performance snapshot](docs/performance.md) records compiler, MIDI, and offline render timings.
- The [voice verification](docs/voice-verification.md) confirms all 22 instruments produce non-silent WAV output.
- The [testing notes](docs/testing.md) list browser compatibility, manual checks, and known limits.

## Demo

- [Silent WebM demo](docs/demo/beatscript-demo.webm) with a 15-second interface walkthrough
- [WAV soundtrack](docs/demo/beatscript-demo.wav) rendered by BeatScript
- [MIDI export](docs/demo/beatscript-demo.mid)
- [Demo script](docs/demo-script.md)

The video is silent because Playwright records browser video without an audio track; the WAV file is the matching rendered soundtrack.

## Project Layout

```text
index.html                 Studio shell
style.css                  Responsive workstation styling
src/lexer.js               Source to tokens
src/parser.js              Compiler and instrument catalog
src/presets.js             Bundled songs
src/scheduler.js           Live lookahead transport
src/synth.js               22-voice Web Audio engine
src/exporter.js            Offline WAV rendering
src/midi.js                Standard MIDI File export
src/midi-input.js          Web MIDI input
src/visualizer.js          Canvas oscilloscope
src/main.js                UI controller and persistence
tests/                     Node unit tests
scripts/                   Static server, E2E, screenshots, demo, benchmark, Pages build
docs/                      Specs, evidence, testing kit, narrative draft
```

## Browser Support

- Automated coverage currently uses Chromium.
- Playback and export use standard Web Audio APIs and are expected to work in current Chrome, Edge, Firefox, and Safari; verify locally before relying on a specific browser.
- Web MIDI input and capture: Chrome and Edge are the primary targets. Browsers without Web MIDI show a disabled input state.
- The UI is checked at desktop and 390 px mobile widths. It uses horizontal scrolling inside the patch bank rather than page-level overflow.

## License

MIT. See [LICENSE](LICENSE).
