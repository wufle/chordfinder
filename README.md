# ChordFinder

Play a chord on your MIDI keyboard and ChordFinder tells you what it is and where to go next.

![Main screen](design/main-screen.png)

- Names the chord you're holding, including inversions
- Suggests next chords on a circle of fifths, with the reason for each
- Previews a suggestion on the keys before you play it

Runs in desktop Chrome or Edge (Web MIDI). See [PLAN.md](PLAN.md) for the full plan and build phases.

## Getting started

```sh
npm install
npm run dev     # open the printed localhost URL in Chrome or Edge
npm test        # unit tests
npm run build   # production build in dist/
```

Plug in a USB MIDI keyboard before or after opening the page and allow MIDI access when the browser asks. No keyboard? Click the on-screen keys to toggle notes.

**Status:** Phase 1 (MIDI in, keys light up) is done. Phase 2 (naming the chord) is next.
