/** Basic MIDI note helpers. Key-aware spelling arrives in phase 2. */

const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;

const BLACK_PITCH_CLASSES = new Set([1, 3, 6, 8, 10]);

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function isBlack(midi: number): boolean {
  return BLACK_PITCH_CLASSES.has(pitchClass(midi));
}

/** MIDI 60 is C4 (scientific pitch notation). */
export function octave(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function noteName(midi: number): string {
  return SHARP_NAMES[pitchClass(midi)]!;
}

export function noteNameWithOctave(midi: number): string {
  return `${noteName(midi)}${octave(midi)}`;
}
