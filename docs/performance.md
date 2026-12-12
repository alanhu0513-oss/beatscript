# Performance Snapshot

Generated 2026-12-12 with `npm run benchmark`.

## Environment

- CPU: Apple M2
- Memory: 8 GB
- Node: v24.15.0
- Browser: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36

## Compiler And MIDI Export

Median of 100 runs per preset. MIDI export includes conductor, tempo, section markers, program changes, note timing, and swing quantization.

| Preset | Bars | Parse | MIDI build | MIDI size |
| --- | ---: | ---: | ---: | ---: |
| Heavy Brass Drop | 10 | 0.15 ms | 0.23 ms | 3.1 KB |
| Minimal Groove | 2 | 0.05 ms | 0.07 ms | 0.8 KB |
| Synthwave Arpeggio | 6 | 0.10 ms | 0.13 ms | 2.2 KB |
| Warehouse Protocol | 6 | 0.08 ms | 0.13 ms | 1.9 KB |
| Velvet Room | 4 | 0.07 ms | 0.12 ms | 1.6 KB |
| Cinematic Ascent | 5 | 0.07 ms | 0.12 ms | 1.8 KB |

## Offline WAV Render

One render per preset at 44.1 kHz, 16-bit stereo. Time includes synthesis, effects, automation, and WAV encoding.

| Preset | Audio length | Render time | WAV size |
| --- | ---: | ---: | ---: |
| Heavy Brass Drop | 22.3 s | 2.37 s | 3.8 MB |
| Minimal Groove | 7.6 s | 0.43 s | 1.3 MB |
| Synthwave Arpeggio | 16.9 s | 1.44 s | 2.8 MB |
| Warehouse Protocol | 14.5 s | 0.84 s | 2.4 MB |
| Velvet Room | 15.3 s | 1.22 s | 2.6 MB |
| Cinematic Ascent | 16.1 s | 1.77 s | 2.7 MB |

## Interpretation

Parsing and MIDI generation are comfortably interactive for scripts of this size. WAV rendering is intentionally an offline, progress-reported task because it renders the entire arrangement with effects and a reverb tail.
