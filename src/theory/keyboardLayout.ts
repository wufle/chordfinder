import { isBlack } from './notes';

/** Standard keyboard sizes and the MIDI range each one covers. */
export const KEYBOARD_RANGES = {
  25: { low: 48, high: 72 }, // C3–C5
  37: { low: 48, high: 84 }, // C3–C6
  49: { low: 36, high: 84 }, // C2–C6
  61: { low: 36, high: 96 }, // C2–C7
  76: { low: 28, high: 103 }, // E1–G7
  88: { low: 21, high: 108 }, // A0–C8
} as const;

export type KeyboardSize = keyof typeof KEYBOARD_RANGES;

export const KEYBOARD_SIZES = Object.keys(KEYBOARD_RANGES).map(Number) as KeyboardSize[];

export interface KeyLayout {
  midi: number;
  black: boolean;
  /** Left edge as a fraction (0–1) of the keyboard width. */
  left: number;
  /** Width as a fraction (0–1) of the keyboard width. */
  width: number;
}

/** Width of a black key relative to a white key, matching the mockups. */
const BLACK_WIDTH_RATIO = 0.58;

/**
 * Lay out keys from `low` to `high` inclusive. White keys share the width
 * equally; each black key is centred on the boundary between its neighbours.
 * A range that starts or ends on a black key is widened to the nearest white.
 */
export function layoutKeyboard(low: number, high: number): KeyLayout[] {
  if (high < low) throw new Error(`Invalid range ${low}–${high}`);
  let lo = low;
  let hi = high;
  if (isBlack(lo)) lo -= 1;
  if (isBlack(hi)) hi += 1;

  let whiteCount = 0;
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whiteCount++;
  const whiteWidth = 1 / whiteCount;
  const blackWidth = whiteWidth * BLACK_WIDTH_RATIO;

  const keys: KeyLayout[] = [];
  let whiteIndex = 0;
  for (let m = lo; m <= hi; m++) {
    if (isBlack(m)) {
      // Black key sits on the boundary after the previous white key.
      keys.push({ midi: m, black: true, left: whiteIndex * whiteWidth - blackWidth / 2, width: blackWidth });
    } else {
      keys.push({ midi: m, black: false, left: whiteIndex * whiteWidth, width: whiteWidth });
      whiteIndex++;
    }
  }
  return keys;
}
