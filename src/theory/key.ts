import { Key, Note } from '@tonaljs/tonal';
import { pitchClass } from './notes';

export type Mode = 'major' | 'minor';

export interface MusicalKey {
  /** Tonic spelled as a note name, e.g. "C", "F#", "Bb". */
  tonic: string;
  mode: Mode;
}

export const DEFAULT_KEY: MusicalKey = { tonic: 'C', mode: 'major' };

/** Tonics offered in the key picker, using the conventional spelling for each. */
export const MAJOR_TONICS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const;
export const MINOR_TONICS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'] as const;

export function keyLabel(key: MusicalKey): string {
  return `${prettyAccidentals(key.tonic)} ${key.mode}`;
}

export function sameKey(a: MusicalKey, b: MusicalKey): boolean {
  return a.mode === b.mode && Note.chroma(a.tonic) === Note.chroma(b.tonic);
}

/** Diatonic scale of the key (natural minor for minor keys). */
export function keyScale(key: MusicalKey): string[] {
  return key.mode === 'major' ? [...Key.majorKey(key.tonic).scale] : [...Key.minorKey(key.tonic).natural.scale];
}

/** Number of sharps (positive) or flats (negative) in the key signature. */
export function keyAlteration(key: MusicalKey): number {
  const major = key.mode === 'major' ? key.tonic : Key.minorKey(key.tonic).relativeMajor;
  return Key.majorKey(major).alteration;
}

/** Usual spelling of the black keys in C major / A minor (borrowed bIII, bVI, bVII; #IV). */
const NEUTRAL_BLACK: Record<number, string> = { 1: 'C#', 3: 'Eb', 6: 'F#', 8: 'Ab', 10: 'Bb' };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const spellerCache = new Map<string, string[]>();

/**
 * Spelling of each pitch class (0–11) in a key: diatonic notes use the key's
 * own names (F# in D major, Gb in Db major). In minor keys the raised 6th and
 * 7th are treated as diatonic too. Other notes follow the key signature's
 * direction, or common practice in keys with no sharps or flats.
 */
export function pitchClassNames(key: MusicalKey): string[] {
  const id = `${key.tonic}:${key.mode}`;
  const cached = spellerCache.get(id);
  if (cached) return cached;

  const alteration = keyAlteration(key);
  const names = SHARP_NAMES.map((sharp, pc) => {
    if (!sharp.includes('#')) return sharp;
    if (alteration > 0) return sharp;
    if (alteration < 0) return FLAT_NAMES[pc]!;
    return NEUTRAL_BLACK[pc]!;
  });

  const diatonic = keyScale(key);
  if (key.mode === 'minor') {
    const m = Key.minorKey(key.tonic);
    diatonic.push(m.melodic.scale[5]!, m.harmonic.scale[6]!);
  }
  for (const n of diatonic) {
    const pc = Note.chroma(n);
    if (pc !== undefined) names[pc] = n;
  }
  spellerCache.set(id, names);
  return names;
}

export function spellPitchClass(pc: number, key: MusicalKey): string {
  return pitchClassNames(key)[pitchClass(pc)]!;
}

/** Display form with real accidentals: "Bb" → "B♭", "F##" → "F𝄪". */
export function prettyAccidentals(name: string): string {
  return name
    .replace(/##/g, '𝄪')
    .replace(/#/g, '♯')
    .replace(/b/g, (m, i: number) => (i === 0 ? m : '♭'));
}
