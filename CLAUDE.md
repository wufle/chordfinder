# ChordFinder

A browser app that reads a MIDI keyboard, names the chord being played and suggests good next chords. Full spec: `PLAN.md`. Visual target: `design/` (PNGs plus `design/mockups.html`, which holds the exact colours, fonts and key styling).

## Stack

- Vite + React + TypeScript (strict mode)
- Web MIDI API for input (Chrome/Edge desktop only; no Safari/iOS)
- `@tonaljs/tonal` for chord detection, scales and Roman numerals
- Vitest for tests
- No backend; localStorage for saved progressions

## How to work

- Build one phase from `PLAN.md` "Build phases" at a time. Stop at the end of each phase so it can be tested on a real keyboard before moving on.
- Keep music logic (note tracking, detection, suggestion scoring) in plain TypeScript modules under `src/theory/`, separate from React components, and cover it with unit tests.
- Detection must handle inversions, missing fifths, one/two-note input and a 40–60 ms debounce for rolled chords. Prefer the candidate whose root is the bass.
- Spell notes for the current key (F# in D major, Gb in Db major).
- Always provide a mouse/click fallback on the on-screen keyboard so the app is usable with no MIDI device.
- Match the design: dark slate background (#1E2230), ivory/ebony keys, chord tones coloured root #F2B544, 3rd #5FC2B0, 5th #A99BF0, 7th #F08A9C; DM Sans; chord names set lead-sheet style with raised extensions.

## Commands

- `npm run dev` to start the dev server (localhost is a secure context, so Web MIDI works)
- `npm test` to run unit tests
- `npm run build` for a production build
