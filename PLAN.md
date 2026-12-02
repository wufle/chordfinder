# ChordFinder — App Plan

## Overview

ChordFinder is a browser app that listens to a MIDI keyboard, names the chord being played, and suggests chords that work well next. It is a writing aid: play something, see what it is, and get a short list of good places to go from there.

The first version targets a desktop browser with a USB MIDI keyboard. It also works without a keyboard by clicking the on-screen keys.

## Core features

Four features make the first version; everything else waits.

| Feature | What it does | Version |
| --- | --- | --- |
| On-screen keyboard | 88 keys (or a smaller range), lights up keys held on the MIDI keyboard; clickable as a fallback | v1 |
| Chord identification | Names the held notes live, e.g. Cmaj7, Am/E, G7sus4, with inversion and bass note | v1 |
| Chord suggestions | Shows 6–8 chords that commonly follow, grouped by function, each playable by click | v1 |
| Key setting | Pick a key, or let the app guess it from recent chords | v1 |
| Progression strip | Records the chords played into a timeline you can replay, reorder and save | v2 |
| Audio | Built-in synth sound so the app plays suggestions back | v2 |
| Export | Save a progression as MIDI or chord text | v3 |

## Platform and tech stack

Build it as a web app: the browser's Web MIDI API reads the keyboard directly, with no drivers or install.

| Layer | Choice | Why |
| --- | --- | --- |
| MIDI input | Web MIDI API (`navigator.requestMIDIAccess`) | Native in Chrome and Edge; plug in and go |
| Language | TypeScript | Chord logic has lots of edge cases; types catch them |
| UI | React + Vite | Fast to build, easy to deploy as static files |
| Music theory | Tonal.js (`@tonaljs/tonal`) | Chord detection, scales and Roman numerals already solved |
| Sound (v2) | Tone.js or plain Web Audio | Plays suggestions back |
| Storage | Browser localStorage | Saved progressions, no server needed |
| Hosting | GitHub Pages or any static host | Free, HTTPS (Web MIDI needs a secure context) |

Safari and iOS do not support Web MIDI, so v1 is desktop Chrome or Edge. A native wrapper (Electron or Tauri) is the fallback if that ever matters.

## Chord detection

Detection turns the set of held MIDI notes into a chord name, re-run on every note-on and note-off.

1. Track held notes: a set of MIDI note numbers, updated on note-on and note-off (velocity 0 counts as off). Honour the sustain pedal (CC 64) as an option.
2. Debounce about 40–60 ms so a rolled chord is read once, not as three partial chords.
3. Reduce to pitch classes (note mod 12) and note the lowest key as the bass.
4. Match against chord templates as intervals from each possible root: triads, sixths, sevenths, sus, add9, 9/11/13, dim, aug. Tonal's `Chord.detect` does this and returns ranked candidates.
5. Pick the best candidate: prefer the one whose root is the bass, then the simplest name. Show others as "also reads as" (C6 = Am7/C).
6. Spell notes for the current key, so it shows F# in D major and Gb in Db major.

Edge cases to handle: one or two notes (show the note or interval, not a chord), missing fifths, and clusters that match nothing (show the notes only).

## Chord suggestions

Start with rules from functional harmony; they are predictable, explainable and need no data. Each suggestion gets a score and a short reason.

| Source | Example after C in C major | Tag shown |
| --- | --- | --- |
| Diatonic chords of the key | Dm, Em, F, G, Am | "in key" |
| Common next-chord moves (I→IV, IV→V, V→I, ii→V, vi→IV) | F, G | "strong" |
| Circle of fifths, up or down a fifth | F, G | "fifth move" |
| Secondary dominants (V of the next chord) | A7 (leads to Dm), E7 (leads to Am) | "tension" |
| Borrowed chords from the parallel minor | Fm, Ab, Bb | "colour" |
| Common-tone neighbours, sharing 2+ notes | Am, Em | "smooth" |

Score each candidate from a hand-tuned table of move strengths, add a bonus for shared notes, and show the top 6–8 grouped by tag. If no key is set, guess it from the last 4–8 chords by matching against major and minor scales.

Later option: learn move probabilities from a chord-progression dataset (a Markov chain on Roman numerals). Keep the rule engine as the explainer either way.

## Design

The mockups in `design/` are the visual target. `design/mockups.html` is their source and holds the exact palette, type and keyboard styling.

### Main screen

![Main screen with Cmaj7 held](design/main-screen.png)

The circle of fifths is the centrepiece: the current key sits at the top, the strongest next moves light up beside it, and related minors glow on the inner ring. Chord names are set like a lead sheet (extensions raised), and each chord tone keeps its own colour on the keys.

### Previewing a suggestion

![Previewing G7 while holding Cmaj7](design/preview.png)

Hover or click a suggestion and the keys to play next appear as dashed outlines. Notes you keep holding get a dark dash. The app picks the voicing closest to your hands, so G7 shows as D F G B.

### Progression builder (v2)

![Progression contour for Cmaj7 Am7 Dm7 G7](design/progression.png)

The progression is drawn as a contour across three levels: home (tonic), away (subdominant) and tension (dominant). The bottom row suggests what could follow the last chord.

## Build phases

Build in five small phases, each ending in something you can play with.

1. **MIDI in, keys light up.** Vite + React + TypeScript project, Web MIDI device picker, on-screen keyboard that highlights held notes. Done when every key on your keyboard lights the right on-screen key.
2. **Name the chord.** Add Tonal, the debounce and the bass-note rule. Done when a test set of 30 chords and inversions all name correctly.
3. **Suggest next chords.** Key picker, the rule-based scorer and the suggestion panel with the circle of fifths. Click a suggestion to preview its keys.
4. **Progression strip and sound.** Record chords as played, replay with a simple synth, save to localStorage.
5. **Polish.** Auto key detection, voicing hints (closest inversion to what you just played), MIDI export.

## Open questions and risks

- [ ] Which keyboard, and how many keys? Sets the on-screen range.
- [ ] Desktop browser only, or do you want it on a phone or tablet too? iOS has no Web MIDI.
- [ ] Which genres matter most? Pop, jazz and blues weight suggestions very differently.
- [ ] Should the app play sound in v1, or rely on the keyboard's own sound?
- [ ] Roman numerals shown alongside chord names, or chord names only?

Main risk: ambiguous chords (C6 vs Am7, dim7 inversions) will sometimes name "wrong". Showing alternate names and letting the key break ties keeps that tolerable.
