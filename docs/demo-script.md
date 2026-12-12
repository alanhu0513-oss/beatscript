# Demo Script

The recorded demo is a 15-second silent WebM with a separate WAV soundtrack. Use this script for a live presentation or a narrated recording.

## Timings

| Time | Action | Spoken track |
| --- | --- | --- |
| 0:00 | Studio visible on Heavy Brass Drop | "This is BeatScript, a music language that runs entirely in the browser." |
| 0:03 | Press Play | "The pattern on screen is the song. No hidden piano roll, no server." |
| 0:07 | Point to section and bar readouts | "The compiler turns each line into bars, and the scheduler keeps audio ahead of the UI." |
| 0:10 | Switch to Velvet Room | "Presets show the range: trap, techno, synthwave, soul, and cinematic music from one small language." |
| 0:14 | Press Play | "The same program drives WAV and MIDI export, including swing, automation, chords, and ties." |
| 0:18 | Click Export MIDI | "MIDI export writes a Standard MIDI File directly in the browser." |
| 0:22 | Click Share | "Songs can be saved as files or embedded in a share URL." |
| 0:26 | Resize to mobile | "The workstation stays usable on a phone-width layout." |
| 0:30 | End card | "BeatScript: write the pattern, hear the song, export the file." |

## Live Demo Sequence

1. Start on Heavy Brass Drop. Do not explain the whole language first.
2. Press Play and let the groove establish.
3. Point to the playhead, section name, bar count, and step count.
4. Stop and switch to Velvet Room.
5. Press Play and let the chord progression establish.
6. Show Export MIDI and Export WAV without waiting for the full render if time is short.
7. Show Share, then open the link in a second tab.
8. Resize to mobile width and show Play, Save, and Share.
9. Return to the code and highlight one chord line and one tie.

## What Not To Say

- Do not claim that users love it before user testing happens.
- Do not call the synth a production-grade DAW.
- Do not claim perfect compatibility with every browser.
- Do not hide that the demo video is silent; point to the WAV soundtrack.

## Recording Notes

- The committed video was captured with Playwright at 1440x900 and 25 fps.
- The soundtrack is a separate offline WAV render of Velvet Room.
- The MIDI file is the matching export.
- To regenerate:

```bash
npm run demo
```
