# Testing And Verification

## Automated Suites

```bash
npm test
npm run test:e2e
npm run verify:voices
npm run benchmark
```

| Command | Coverage | Last result |
| --- | --- | --- |
| `npm test` | Compiler, presets, language errors, MIDI encoding, MIDI input parsing, scheduler timing helpers | 12 passing |
| `npm run test:e2e` | Real Chromium UI, WAV and MIDI downloads, undo/redo, save, share URL, local draft, mocked Web MIDI capture, responsive overflow, console errors | 27 passing |
| `npm run verify:voices` | Every one of the 22 instruments rendered through the offline WAV pipeline and checked for non-silent PCM | 22 passing |
| `npm run benchmark` | All six presets parsed, MIDI-encoded, and offline-rendered with timings and file sizes | 6 presets measured |

### Unit Tests

`tests/parser.test.js`

- Every bundled preset compiles.
- Chords, ties, duration steps, mix, sends, swing, and distortion are represented correctly.
- Repeat expansion updates total bars and section metadata.
- Invalid ties and unknown instruments report source lines.
- The instrument catalog has 22 entries.
- Signed automation values parse.

`tests/midi.test.js`

- Standard MIDI header, format 1, 480 PPQ, and expected track count.
- Conductor title, tempo, time signature, and section markers.
- Drum channel, kick note, swing tick offset.
- Bass program change, note duration, and odd-step timing.
- Chord notes on a melodic track.
- Empty programs are rejected.

`tests/midi-input.test.js`

- Note names and octaves.
- Velocity normalization.
- Note-on, note-off, and note-on with zero velocity.
- Short messages are ignored.

`tests/scheduler.test.js`

- Step duration at multiple tempos.
- Swing affects only odd sixteenth steps.

### Browser Tests

The E2E script starts a local static server, launches Chromium, and checks:

- Bundled preset loading and default live patch.
- MIDI export download with an SMF header.
- WAV export download with a RIFF header and nontrivial file size.
- Undo and redo.
- `.bs` file save and exact content.
- Share URL creation, clipboard copy, and exact restore in a second page.
- Local draft restoration after reload.
- Web MIDI connection through a mocked browser MIDI access object.
- Chord and note capture quantized to a new section.
- Capture as a single undo step.
- Playback and compilation after capture.
- No page-level overflow at 1440 px or 390 px.
- File actions remain visible on mobile.
- No console errors or page errors.

Web MIDI is mocked at the browser API boundary. This verifies message handling, quantization, UI state, and playback integration without requiring physical hardware.

## Evidence Files

- [Performance snapshot](performance.md)
- [Voice verification](voice-verification.md)
- [Demo video](demo/beatscript-demo.webm)
- [Rendered demo audio](demo/beatscript-demo.wav)
- [Demo MIDI](demo/beatscript-demo.mid)

## Manual QA Checklist

- [x] All six presets compile and play.
- [x] All 22 instruments produce non-silent WAV output.
- [x] WAV export produces stereo 44.1 kHz 16-bit PCM.
- [x] MIDI export opens as a valid Standard MIDI File.
- [x] Compile errors show a message, kicker, line number, and highlighted line.
- [x] Patch insertion updates the editor and keeps it focused.
- [x] Share links restore the exact source.
- [x] Local drafts survive a reload.
- [x] Desktop and 390 px mobile layouts avoid page-level horizontal overflow.
- [x] Playback continues after MIDI capture appends a section.

Items that still require real-world verification:

- Physical MIDI keyboard or controller testing.
- Safari and Firefox manual pass.
- Screen reader and keyboard-only audit beyond the implemented shortcuts.
- Long-session memory behavior with many repeated exports.
- User testing with real participants.

## Browser And Environment Notes

- Automated browser coverage currently uses Chromium. The benchmark snapshot records the headless Chrome version used.
- Web MIDI live input requires browser support. Chrome and Edge are the primary targets.
- The E2E suite runs on Node 22 in CI and was also run locally on Node 24.
- WAV export is offline and memory-bound. It is intentionally presented as a progress-reported render rather than real-time recording.
- Share URLs contain the complete compressed source. Extremely large songs should use `.bs` files instead.

## Reproducing The Evidence

```bash
npm ci
npx playwright install chromium
npm test
npm run test:e2e
npm run verify:voices
npm run benchmark
npm run screenshots
npm run demo
```

Generated artifacts:

- `docs/performance.md`
- `docs/voice-verification.md`
- `docs/screenshots/studio-desktop.png`
- `docs/screenshots/studio-mobile.png`
- `docs/demo/beatscript-demo.webm`
- `docs/demo/beatscript-demo.wav`
- `docs/demo/beatscript-demo.mid`
