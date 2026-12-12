export const PRESETS = [
  {
    id: 'heavy-brass-drop',
    name: 'Heavy Brass Drop',
    file: 'heavy-brass-drop.bs',
    code: `tempo 128
swing 0.08
fx reverb 0.18
send horn reverb 0.24
mix horn pan 0.08

let kick_a = x...x...x...x...
let kick_b = x..x..x.x..x..x.
let snare_pat = ....X.......X...
let clap_pat = ....x.......x...
let hat_pat = x.x.x.x.x.x.x.x.
let hat16 = xxxxxxxxxxxxxxxx
let sub = F1 . F1 . F1 . F1 . Ab1 . Ab1 . Bb1 . Bb1 .
let brass = [F3 Ab3 C4] ~ ~ ~ [F3 Ab3 C4] ~ ~ ~ [Eb3 G3 Bb3] ~ ~ ~ [Bb3 D4 F4] ~ ~ ~
let stab = [F3 Ab3 C4] ~ . . [Ab3 C4 Eb4] ~ . . [Bb3 D4 F4] ~ . . [C4 Eb4 G4] ~ . .

section Intro {
  distort 0.08
  kick kick_a
  hat hat_pat
  rim ..o...o...o...o.
}

section Build {
  distort 0.24
  repeat 2 {
    kick kick_a
    snare snare_pat
    hat hat_pat
    bass sub
  }
}

section Drop {
  distort 0.55
  repeat 3 {
    kick kick_b
    snare snare_pat
    hat hat_pat
    clap clap_pat
    bass sub
    horn brass
  }
}

section Break {
  distort 0.32
  kick kick_a
  snare snare_pat
  hat hat16
  bass sub
  pad brass
}

section Final_Drop {
  distort 0.72
  repeat 2 {
    kick kick_a
    snare snare_pat
    hat hat_pat
    clap clap_pat
    bass sub
    horn stab
  }
  kick kick_b
  snare snare_pat
  hat hat16
  bass sub
  horn brass
}`,
  },
  {
    id: 'minimal-groove',
    name: 'Minimal Groove',
    file: 'minimal-groove.bs',
    code: `tempo 118
swing 0.28
fx reverb 0.22
send keys reverb 0.3
mix keys pan -0.16

let kick_pat = x...x...x...x...
let snare_pat = ....x.......x...
let shaker_pat = ..o...o...o...o.
let bassline = C2 . . . G1 . . . Ab1 . . . Bb1 . . .
let turnaround = Bb1 . . . C2 . . . F1 . . . G1 . . .
let chords = [C3 Eb3 G3] ~ ~ ~ [A2 C3 E3] ~ ~ ~ [Ab2 C3 Eb3] ~ ~ ~ [Bb2 D3 F3] ~ ~ ~
let turn_chords = [F2 A2 C3] ~ ~ ~ [G2 B2 D3] ~ ~ ~ [Ab2 C3 Eb3] ~ ~ ~ [Bb2 D3 F3] ~ ~ ~
let melody = Eb4 . G4 . Bb4 ~ ~ ~ Ab4 . G4 . F4 . Eb4 .
let pad_chords = [C3 Eb3 G3] ~ ~ ~ [A2 C3 E3] ~ ~ ~ [Ab2 C3 Eb3] ~ ~ ~ [Bb2 D3 F3] ~ ~ ~

section Groove {
  kick kick_pat
  snare snare_pat
  shaker shaker_pat
  bass bassline
  keys chords
  lead melody
}

section Turnaround {
  distort 0.12
  kick kick_pat
  snare snare_pat
  shaker shaker_pat
  bass turnaround
  keys turn_chords
  pad pad_chords
}`,
  },
  {
    id: 'synthwave-arpeggio',
    name: 'Synthwave Arpeggio',
    file: 'synthwave-arpeggio.bs',
    code: `tempo 108
fx reverb 0.25
fx delay 0.18
send lead delay 0.3
send pad reverb 0.35
mix pad pan -0.12

let kick_pat = x...x...x...x...
let snare_pat = ....x.......x...
let hats = x.x.x.x.x.x.x.x.
let arp = C3 . Eb3 . G3 . Bb3 . C4 . Bb3 . G3 . Eb3 .
let lead = Eb4 . . . F4 . . . G4 . . . Bb4 ~ ~ ~
let bassline = C2 . C2 . Ab1 . Ab1 . F1 . F1 . G1 . G1 .
let pad_chords = [C3 Eb3 G3] ~ ~ ~ [Ab2 C3 Eb3] ~ ~ ~ [F2 Ab2 C3] ~ ~ ~ [G2 Bb2 D3] ~ ~ ~

section Intro {
  distort 0.08
  kick x...x...x...x...
  hat x.x.x.x.x.x.x.x.
  pad pad_chords
  horn arp
}

section Drive {
  distort 0.2
  repeat 2 {
    kick kick_pat
    snare snare_pat
    hat hats
    bass bassline
    pad pad_chords
    horn arp
  }
}

section Chorus {
  distort 0.32
  repeat 2 {
    kick kick_pat
    snare snare_pat
    hat hats
    bass bassline
    pad pad_chords
    lead lead
  }
}

section Outro {
  distort 0.16
  kick kick_pat
  snare snare_pat
  hat hats
  bass bassline
  strings pad_chords
}`,
  },
  {
    id: 'warehouse-protocol',
    name: 'Warehouse Protocol',
    file: 'warehouse-protocol.bs',
    code: `tempo 132
swing 0.06
fx reverb 0.16
fx delay 0.22
send acid delay 0.2
mix clap pan 0.14

let kick = x...x...x...x...
let clap = ....x.......x...
let openhat = ..x...x...x...x.
let shaker = ..o...o...o...o.
let perc = ..x..x....x..x..
let acid = C2 . C2 Eb2 . C2 . G1 . C2 . Bb1 . C2 . G1
let stab = [C3 Eb3 G3] ~ . . [C3 Eb3 G3] ~ . . [Bb2 D3 F3] ~ . . [G2 Bb2 D3] ~ . .
let sub = C1 ~ ~ . C1 ~ ~ . Ab1 ~ ~ . G1 ~ ~ .

section Intro {
  distort 0.12
  kick kick
  shaker shaker
  acid acid
  mix acid level 0.7
}

section Build {
  distort 0.34
  repeat 2 {
    kick kick
    clap clap
    openhat openhat
    shaker shaker
    acid acid
    sub sub
  }
}

section Peak {
  distort 0.62
  fx delay 0.34
  repeat 3 {
    kick kick
    clap clap
    openhat openhat
    rim perc
    acid acid
    sub sub
    organ stab
  }
}`,
  },
  {
    id: 'velvet-room',
    name: 'Velvet Room',
    file: 'velvet-room.bs',
    code: `tempo 82
swing 0.38
fx reverb 0.35
fx delay 0.12
send keys reverb 0.36
send lead reverb 0.3
mix keys pan -0.2
mix strings pan 0.18

let kick_soft = x.....x...x.....
let snare_pat = ....x.......x...
let rim_pat = ..o...o...o...o.
let bassline = F2 . . . A2 . . . D2 . . . G2 . . .
let keys_chords = [F3 A3 C4] ~ ~ ~ [E3 G3 B3] ~ ~ ~ [D3 F3 A3] ~ ~ ~ [G3 B3 D4] ~ ~ ~
let pad_chords = [F3 A3 C4] ~ ~ ~ [E3 G3 B3] ~ ~ ~ [D3 F3 A3] ~ ~ ~ [G3 B3 D4] ~ ~ ~
let melody = A4 . C5 . E5 ~ ~ ~ D5 . C5 . A4 ~ ~ ~
let crash_hit = x...............

section Lounge {
  kick kick_soft
  snare snare_pat
  rim rim_pat
  bass bassline
  keys keys_chords
  lead melody
}

section Chorus {
  distort 0.08
  crash crash_hit
  kick kick_soft
  snare snare_pat
  rim rim_pat
  bass bassline
  keys keys_chords
  strings pad_chords
  lead melody
  repeat 2 {
    kick kick_soft
    snare snare_pat
    rim rim_pat
    bass bassline
    keys keys_chords
    strings pad_chords
    lead melody
  }
}`,
  },
  {
    id: 'cinematic-ascent',
    name: 'Cinematic Ascent',
    file: 'cinematic-ascent.bs',
    code: `tempo 96
fx reverb 0.46
fx delay 0.12
send strings reverb 0.35
send choir reverb 0.42
mix choir pan 0.18

let kick = x.......x.......
let tom = ....x.......x...
let crash = x...............
let sub = C1 ~ ~ ~ . . . . Ab1 ~ ~ ~ . . . .
let strings_a = [C3 Eb3 G3] ~ ~ ~ [Ab2 C3 Eb3] ~ ~ ~ [Eb3 G3 Bb3] ~ ~ ~ [Bb2 D3 F3] ~ ~ ~
let choir_a = [C4 Eb4 G4] ~ ~ ~ [Ab3 C4 Eb4] ~ ~ ~ [Eb4 G4 Bb4] ~ ~ ~ [Bb3 D4 F4] ~ ~ ~
let horn_a = G3 ~ ~ ~ Ab3 ~ ~ ~ Bb3 ~ ~ ~ G3 ~ ~ ~
let keys_line = C4 . Eb4 . G4 . Bb4 . Ab4 . G4 . F4 . Eb4 .

section Rise {
  distort 0.04
  crash crash
  kick kick
  sub sub
  pad strings_a
  choir choir_a
}

section Lift {
  distort 0.16
  repeat 2 {
    kick kick
    tom tom
    sub sub
    strings strings_a
    choir choir_a
    horn horn_a
  }
}

section Summit {
  distort 0.28
  repeat 2 {
    crash crash
    kick kick
    tom tom
    sub sub
    keys keys_line
    strings strings_a
    choir choir_a
    horn horn_a
  }
}`,
  },
];
