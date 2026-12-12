# Application Narrative Draft

This is a structure, not a finished personal essay. Replace every bracketed placeholder with true details. Do not submit claims about users, awards, or outcomes that did not happen.

## Verified Project Facts

- Live studio: https://alanhu0513-oss.github.io/beatscript/
- Source: https://github.com/alanhu0513-oss/beatscript
- 22 synthesized instruments, six bundled presets, and WAV/MIDI export.
- 12 unit tests and 27 automated browser checks pass locally and in GitHub Actions.
- All 22 instruments were verified to produce non-silent audio.
- Six preset renders take 0.43-2.37 seconds in the measured offline benchmark.
- The stack is vanilla HTML, CSS, and ES modules with no runtime dependencies.
- User-provided music background: ABRSM Grade 5 piano, Grade 5 music theory, then French horn through Grades 6 and 8.

## Story Spine

1. Music background: piano, French horn, notation, practice, and performance.
2. Tension: the tools you tried demanded either musical knowledge or programming knowledge, but not both in a way that felt immediate.
3. Insight: a tiny language could make musical structure visible without hiding the sound.
4. Build: the first version, the first failure, and the decision that changed the architecture.
5. Evidence: tests, exports, performance, and feedback from real people.
6. Learning: what you now understand about interfaces, correctness, or creative tools.
7. Next: the specific question you want to explore next.

## 150-Word Draft

This draft uses the supplied music background, verified project claims, and one informal tester's feedback. It does not claim a formal user study.

> I began piano as a child and earned ABRSM Grade 5 in piano and Grade 5 music theory before switching to French horn, where I earned Grades 6 and 8. Those years taught me that a performance is built from structure: tempo, repetition, dynamics, and timing. BeatScript makes that structure visible and audible at once. It is a browser music language and studio: compact sixteen-step patterns compile into one deterministic program that drives live playback, WAV rendering, and MIDI export. That shared representation keeps the compiler, scheduler, and exporter from disagreeing about swing or automation. I verified the system with 12 unit tests, 27 browser checks, and a 22-voice audio check. One early tester described it as useful and insightful because it let them imagine genres outside modern conventions. The project is rigorous enough to trust and open enough to invite experimentation. Next, I want to study how interfaces can teach musical structure without requiring formal notation.

## Long Draft Prompts

### Opening

Describe one concrete moment. Avoid generic statements such as "I have always loved music and technology."

- Where were you?
- What sound or tool frustrated you?
- What did you try to make?
- What failed?

### Problem

State the problem in one sentence a non-technical reader can understand.

- Who struggles with existing tools?
- What do they have to learn first?
- What is lost when the first step is too large?

### Insight

Explain the design idea without jargon.

- Why a language instead of a piano roll?
- Why keep the code visible?
- Why run entirely in the browser?
- What should stay simple?

### Build

Choose two technical decisions and explain them through consequences.

- The compiler produces a flat program so live playback and export share timing.
- The scheduler uses lookahead so audio does not depend on animation frames.
- MIDI export writes bytes directly instead of adding a dependency.
- MIDI capture quantizes notes into source text, so recordings stay editable.

Describe one bug that took real effort. Good candidates:

- Swing and automation diverging between live playback and WAV export.
- Note durations from ties crossing steps or bars.
- MIDI capture landing on the wrong sixteenth.
- Shared URLs or drafts overriding newer work.
- Mobile layout overflow caused by the patch bank.

Explain how you found it, what you changed, and how you verified the fix.

### Evidence

Use exact, verifiable numbers and link to the artifacts.

- Unit tests: 12 passing.
- Browser checks: 27 passing.
- Voice verification: 22 of 22 instruments produce non-silent PCM.
- Presets rendered: 6.
- Performance snapshot: parser and MIDI conversion take 0.05-0.23 ms; six preset WAV renders take 0.43-2.37 seconds.
- Informal feedback: one tester described the studio as useful and insightful, especially for imagining genres outside modern conventions.
- Formal user testing: not yet collected. Do not invent additional participant responses or quotes.

### User Feedback

This entry records one informal, anonymous response. It is not a controlled usability session.

- Number of participants: 1 informal tester.
- Context: unstructured feedback after trying the hosted studio.
- What resonated: the ability to imagine genres that do not conform to modern-day categories; the tester called this a refreshing perspective.
- What they could do without help: not observed.
- Where they got stuck: not observed.
- What you changed: no change attributed yet; validate with a task-based session first.
- What improved on retest: not measured.
- What remains unsolved: whether the same reaction occurs for users with different musical backgrounds.

### Learning

Answer one question honestly:

- What did you learn about making complex state visible?
- What did you learn about testing audio software?
- What did you learn about asking for help without leading the user?
- What did you learn about cutting scope?

### Next

Name one specific next step and why it matters. Avoid "make it bigger" or "add AI."

Examples:

- A piano-roll view synchronized with the editor.
- Arrangement automation lanes.
- A guided tutorial that teaches one language feature at a time.
- Better accessibility for the patch bank and transport.

## Evidence Links

- [README](../README.md)
- [Language specification](language.md)
- [Architecture](architecture.md)
- [Testing](testing.md)
- [Performance](performance.md)
- [Voice verification](voice-verification.md)
- [User-testing kit](user-testing.md)
- [Demo script](demo-script.md)
- [Demo video](demo/beatscript-demo.webm)

## Final Checks

- Every bracket placeholder is replaced.
- Every claim is true and links to evidence or a specific experience.
- User quotes have permission and are anonymized.
- The essay sounds like you, not like a product page.
- The first paragraph contains a scene, not a summary.
- The last paragraph contains a concrete next question.
