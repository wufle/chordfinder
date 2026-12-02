# ChordFinder

Play a chord on your MIDI keyboard and ChordFinder tells you what it is and where to go next.

![Main screen](design/main-screen.png)

- Names the chord you're holding, including inversions
- Suggests next chords on a circle of fifths, with the reason for each
- Previews a suggestion on the keys before you play it

**Try it: https://wufle.github.io/chordfinder/** (desktop Chrome or Edge; works without a keyboard too).

Runs in desktop Chrome or Edge (Web MIDI). See [PLAN.md](PLAN.md) for the full plan and build phases.

## Getting started

```sh
npm install
npm run dev     # open the printed localhost URL in Chrome or Edge
npm test        # unit tests
npm run build   # production build in dist/
```

Plug in a USB MIDI keyboard before or after opening the page and allow MIDI access when the browser asks. No keyboard? Click the on-screen keys to toggle notes.

Browsers keep audio muted until you click or press a key on the page, so click once to turn on the built-in sound (the **Sound** pill pulses until you do). Untick it if your keyboard has its own speakers.

## What's in it

- **Explore:** the chord you're holding, set lead-sheet style with each tone coloured, plus 6–8 suggestions for what comes next. Each suggestion has a Roman numeral and a reason. Hover or click a suggestion (or a cell on the circle of fifths) to see the closest voicing as dashed keys.
- **Progression:** every chord you play is recorded. Replay at any tempo, loop it, drag to reorder, save to the browser, export as MIDI or copy as chord text.
- **Practice:** play along with your progression. The keys to press are shown as dashed outlines and the app waits for you (or keeps a beat in "In time" mode, speeding up after each perfect round).
- **Share:** "Share link" copies a link that opens your progression for anyone.
- **Key:** detected from what you play, or pick one from the menu at the top right.
- **Phones and tablets:** works by tapping the on-screen keys (iPhone and iPad can't read a MIDI keyboard). The keyboard docks at the bottom with ◀ ▶ to move octaves. On iPhone, turn the silent switch off to hear sound.
- **Record button:** in the keyboard menu, *Learn* lets your keyboard's record button turn recording on and off.

Music logic lives in `src/theory/` as plain TypeScript with unit tests (`npm test`).
