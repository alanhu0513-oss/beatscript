# BeatScript Language Specification

## A Minimal Program

```text
tempo 120

section Verse {
  kick x...x...x...x...
  hat x.x.x.x.x.x.x.x.
  bass C2 . C2 . Eb2 . G2 . C2 . C2 . Bb1 . G1 .
  lead [C4 Eb4 G4] ~ ~ ~ Bb3 . . . C4 . . . G3 . . .
}
```

Each instrument line is one 16-step bar. Lines that name the same instrument in consecutive statements are compiled as tracks in the same bar. A section ends when the next section starts or the file ends. Source outside a section is placed in an implicit `Main` section.

## Statements

```ebnf
program     = { statement } ;
statement   = tempo | swing | distort | fx | mix | send | let
            | section | repeat | track ;
tempo       = "tempo" number ;
swing       = "swing" number ;
distort     = "distort" number ;
fx          = "fx" ("reverb" | "delay") number ;
mix         = "mix" instrument ("level" | "pan") number ;
send        = "send" instrument ("reverb" | "delay") number ;
let         = "let" name "=" pattern ;
section     = "section" name "{" { statement } "}" ;
repeat      = "repeat" integer "{" { statement } "}" ;
track       = instrument pattern ;
pattern     = { step } ;
step        = "." | "~" | note | chord | hit | variable ;
chord       = "[" note { note } "]" ;
```

Comments start with `//` and continue to the end of the line. Indentation is cosmetic.

## Values And Ranges

| Statement | Range | Default |
| --- | --- | --- |
| `tempo` | 20 to 300 BPM | 125 |
| `swing` | 0.0 to 1.0 | 0.0 |
| `distort` | 0.0 to 1.0 | 0.0 |
| `fx reverb` | 0.0 to 1.0 | 0.0 |
| `fx delay` | 0.0 to 1.0 | 0.0 |
| `mix ... level` | 0.0 to 2.0 | 1.0 |
| `mix ... pan` | -1.0 to 1.0 | 0.0 |
| `send ...` | 0.0 to 1.0 | 0.0 |

Numbers may be signed decimals. Tempo is a song-wide value; it does not create automation. Other state commands apply from the next compiled bar onward.

## Patterns

A pattern must resolve to exactly 16 steps after variable expansion.

| Token | Meaning |
| --- | --- |
| `.` | Rest |
| `x` | Normal hit, velocity 1.0 |
| `X` | Accent, velocity 1.25 |
| `o` | Ghost hit, velocity 0.5 |
| `C4`, `F#3`, `Bb2` | Melodic note |
| `[C4 Eb4 G4]` | Chord |
| `~` | Tie: extend the previous melodic note or chord by one step |
| `patternName` | Insert a `let` pattern |

Accents and ghost hits on melodic instruments use the instrument's default root. A melodic instrument can also use note names directly.

### Chords

Chords are simultaneous notes at one step:

```text
lead [C4 Eb4 G4] . . . [Bb3 D4 F4] ~ ~ ~
```

The tie extends the entire chord. Chords may contain any number of notes. An empty chord is an error.

### Ties

Ties only extend melodic notes or chords. The first step of a track cannot be a tie, and a drum tie is invalid.

```text
lead C4 ~ ~ ~ G3 . . . Bb3 ~ . . C4 . . .
```

The first note has `durationSteps = 4`; the second has `durationSteps = 2`.

### Variables

`let` names a reusable pattern:

```text
let kick_a = x...x...x...x...
let hat_16 = xxxxxxxxxxxxxxxx

section A {
  kick kick_a
  hat hat_16
}
```

Variables are global, cannot shadow reserved words, and cannot be redefined. Circular references are rejected. Variables are expanded recursively before the 16-step validation.

## Sections And Repeats

Sections provide names for the transport and MIDI markers:

```text
section Intro {
  repeat 2 {
    kick x...x...x...x...
  }
}

section Drop {
  kick x..x..x.x..x..x.
}
```

`repeat` expands its body at compile time. Repeat counts must be whole numbers from 1 through 512. The final song is limited to 512 bars.

Sections are top-level statements. Repeats and state commands may be nested.

## Bar Snapshots And Automation

State commands flush the current bar and update the state used by the next bar:

```text
section A {
  distort 0.2
  kick x...x...x...x.
}

section B {
  distort 0.7
  kick x...x...x...x.
  fx delay 0.3
}
```

Every step records the bar's `swing`, `distortion`, `fx`, `mix`, and `sends`. The live scheduler and offline exporter apply that state at the first step of the bar. This makes changes predictable and export-safe.

`mix` and `send` state is merged per instrument:

```text
mix bass level 0.7
mix bass pan -0.25
send bass delay 0.2
```

## Instruments

### Drums

`kick`, `snare`, `hat`, `openhat`, `clap`, `rim`, `tom`, `crash`, `ride`, `shaker`, `cowbell`

Drums ignore note names and use fixed MIDI notes during export.

### Bass

| Instrument | Default root |
| --- | --- |
| `sub` | C1 |
| `bass` | C2 |
| `acid` | C2 |

### Melodic

| Instrument | Default root |
| --- | --- |
| `pluck` | C4 |
| `keys` | C4 |
| `pad` | C4 |
| `lead` | C4 |
| `horn` | C4 |
| `strings` | C4 |
| `organ` | C3 |
| `choir` | C4 |

## Errors

Compiler errors include the source line and column:

```text
Line 4: The snare pattern must contain exactly 16 steps, but it has 15
```

Error classes:

- `SyntaxError` for malformed source, invalid ranges, duplicate tracks, and bad ties.
- `ReferenceError` for undefined or circular variables.
- `InternalError` for impossible sequencer states.

The studio displays the message, highlights the line, and scrolls the editor to it.

## Limits

| Limit | Value |
| --- | --- |
| Steps per pattern | Exactly 16 |
| Audio steps per bar | 16 |
| Repeat count | 1 to 512 |
| Total bars | 512 |
| Instruments | 22 |
| Undo snapshots | 120 |

## MIDI Representation

- Format 1, 480 PPQ, 120 ticks per sixteenth step.
- Conductor track: title, tempo, 4/4 time signature, section markers.
- Drum instruments use MIDI channel 10 and fixed drum notes.
- Melodic instruments use General MIDI program changes.
- Ties become note durations.
- Swing delays odd sixteenth steps in ticks.
- Track order follows the instrument catalog.

## WAV Representation

- 44.1 kHz sample rate.
- 16-bit signed PCM.
- Stereo.
- Includes live timing rules, automation, effects, and a 3.5-second render tail for reverb and delay.
