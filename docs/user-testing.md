# User Testing Kit

## Purpose

Use this kit to test whether musicians and programmers can understand, operate, and trust BeatScript without help. The goal is evidence, not compliments. Do not publish user-testing claims until sessions have actually happened and participants have consented to the level of detail you share.

## What To Test

Prioritize the riskiest assumptions:

1. Can a new user understand what the app does within one minute?
2. Can they make a deliberate musical change without editing source blindly?
3. Do errors feel recoverable or discouraging?
4. Is MIDI/WAV export discoverable and understandable?
5. Does the mobile layout still feel usable?
6. Would the participant use it again, and for what?

## Participants

Recruit 5 to 8 people across two rough groups:

- Musicians who do not normally code.
- Programmers or students who do not normally make music.

Useful recruiting channels:

- School music and coding clubs.
- Classmates with recording, production, or DAW experience.
- Teacher or mentor referrals.
- Discord or community servers where self-promotion is allowed.

Avoid recruiting only close friends. Include at least two people who have never seen the project.

## Session Setup

- Duration: 25 minutes.
- Format: in person or screen share.
- Record with permission: screen, audio, and optional video.
- Have a facilitator and a note taker if possible.
- Use the participant's own browser first, then a Chromium-based browser if Web MIDI is part of the test.
- Do not help unless the participant is blocked for more than two minutes or becomes frustrated.
- Ask participants to think aloud.

## Consent Script

Read or adapt this before recording:

> Thank you for helping test BeatScript. I am checking the interface and the language, not you. There are no wrong answers. I will ask you to complete a few tasks while thinking aloud. With your permission, I would like to record the screen and audio so I can review what happened. I will not publish your name or identifiable recording without separate permission. You can stop at any time and ask me to delete the recording. Do you consent to participating and to being recorded?

Record consent explicitly:

- Participant code:
- Date:
- Recording consent: yes / no
- Permission to quote anonymously: yes / no
- Permission to use clips publicly: yes / no

## Pre-Session Questions

1. How much music-making experience do you have?
2. Have you used a DAW, tracker, or hardware sequencer?
3. Have you written code before?
4. How comfortable are you with browser audio tools?
5. What would make a browser music tool worth using?

## Tasks

Ask participants to narrate what they expect before each action.

### Task 1: First Impression

> Open the app. Without clicking Play yet, tell me what you think it does and where you would start.

Observe: first fixation, wording understood, confusion about code or transport.

### Task 2: Play A Preset

> Play a preset and then switch to a different preset.

Success: audio starts, transport changes, participant can identify the current song.

### Task 3: Make A Musical Change

> Change the tempo to 100 BPM and make the kick drum hit every quarter note. Use whichever method you prefer.

Success: script compiles and playback reflects the change.

Observe: whether they use the patch bank, syntax help, or edit blindly.

### Task 4: Recover From An Error

> Make a deliberate mistake in the code, try to play it, and then recover.

Success: participant notices the error message, locates the line, fixes it, and plays again.

Observe: emotional response, whether the red state feels blaming, whether the line highlight helps.

### Task 5: Export

> Export the song as a MIDI file. Then tell me where you would expect to find the downloaded file.

Success: MIDI download starts and participant understands the result.

Optional: repeat with WAV and ask which format they would use for which purpose.

### Task 6: Share And Restore

> Create a share link and open it in a new tab. Confirm that the song is the same.

Success: link copies, opens, and restores the exact song.

### Task 7: MIDI Capture

Only run if a MIDI device is available or a browser mock is acceptable for a demo:

> Connect a MIDI keyboard, choose a sound, record a short pattern, and play it back.

Success: device connects, capture arms, notes appear in the editor, and playback succeeds.

### Task 8: Mobile Check

> Resize the window to a phone width, or open it on your phone. Find Play, Save, and Share.

Success: controls remain usable and the page does not overflow horizontally.

## Observation Sheet

Copy this table for each participant.

| Field | Notes |
| --- | --- |
| Participant code | |
| Browser / device | |
| Task 1 first impression | |
| Task 2 result / time | |
| Task 3 result / time | |
| Task 4 result / time | |
| Task 4 emotional response | |
| Task 5 result / time | |
| Task 6 result / time | |
| Task 7 result / time | |
| Task 8 result / time | |
| Confusing words | |
| Bugs found | |
| Feature requests | |
| Quotes worth requesting permission to use | |
| Severity summary | |

Severity labels:

- Blocker: participant cannot complete the core task.
- Major: participant completes the task only with help or after significant confusion.
- Minor: participant completes the task but loses time or confidence.
- Polish: cosmetic or preference issue.

## Post-Session Survey

Use a 1 to 7 scale.

1. The purpose of the app was clear.
2. The language was easy to read.
3. I knew what to do next.
4. Error messages helped me recover.
5. Exporting my work was easy.
6. The app felt responsive.
7. The interface felt trustworthy.
8. I would use this again for a real project.
9. I would recommend it to a friend.
10. The mobile layout was usable.

Open questions:

- What was the most useful part?
- What was the most frustrating part?
- What did you expect to exist that was missing?
- What would you change first?
- Who do you think this is for?

## Interview Prompts

- Walk me through what you thought this app was before you pressed Play.
- When you saw the code, what did you expect it to control?
- Tell me about the moment you felt most confident.
- Tell me about the moment you felt least confident.
- What did the error message make you think?
- If you could keep only one feature, what would it be?
- What would stop you from using this again?

## Analysis

1. Transcribe or summarize each session within 24 hours.
2. Tag observations by task and severity.
3. Group repeated issues into themes.
4. Separate usability problems from missing features.
5. Pick the top three changes by severity and frequency.
6. Implement changes, then rerun the affected tasks with two participants.

Do not report an average score as the whole story. Include the task failures and the quotes that explain them.

## Iteration Log Template

| Round | Participant | Issue | Severity | Evidence | Change made | Retest result |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | P01 | | | | | |
| 1 | P02 | | | | | |
| 2 | P03 | | | | | |

## Privacy

- Keep raw recordings and notes outside the public repository unless every participant has explicitly consented.
- Use participant codes in public summaries.
- Remove names, faces, voice, browser profiles, file paths, and other identifiers.
- Delete recordings on request.
- Do not invent quotes, participants, completion rates, or satisfaction scores.

## Definition Of Done

User testing is complete when:

- At least five participants have attempted the core tasks.
- Notes and consent records exist.
- Findings are grouped by severity.
- At least one iteration has been made and retested.
- A results summary distinguishes what changed from what remains a known limitation.
