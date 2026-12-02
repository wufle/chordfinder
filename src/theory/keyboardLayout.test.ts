import { describe, expect, it } from 'vitest';
import { KEYBOARD_RANGES, KEYBOARD_SIZES, layoutKeyboard } from './keyboardLayout';
import { isBlack, noteNameWithOctave } from './notes';

describe('layoutKeyboard', () => {
  it.each(KEYBOARD_SIZES)('%i-key range has that many keys', (size) => {
    const { low, high } = KEYBOARD_RANGES[size];
    expect(layoutKeyboard(low, high)).toHaveLength(size);
  });

  it('88 keys run A0 to C8 with 52 white keys', () => {
    const keys = layoutKeyboard(21, 108);
    expect(noteNameWithOctave(keys[0]!.midi)).toBe('A0');
    expect(noteNameWithOctave(keys.at(-1)!.midi)).toBe('C8');
    expect(keys.filter((k) => !k.black)).toHaveLength(52);
  });

  it('white keys tile the full width without gaps', () => {
    const whites = layoutKeyboard(36, 96).filter((k) => !k.black);
    whites.forEach((k, i) => expect(k.left).toBeCloseTo(i * k.width));
    const last = whites.at(-1)!;
    expect(last.left + last.width).toBeCloseTo(1);
  });

  it('centres each black key on the boundary between its white neighbours', () => {
    const keys = layoutKeyboard(60, 72);
    const cSharp = keys.find((k) => k.midi === 61)!;
    const d = keys.find((k) => k.midi === 62)!;
    expect(cSharp.black).toBe(true);
    expect(cSharp.left + cSharp.width / 2).toBeCloseTo(d.left);
  });

  it('widens a range that starts or ends on a black key', () => {
    const keys = layoutKeyboard(61, 70);
    expect(isBlack(keys[0]!.midi)).toBe(false);
    expect(isBlack(keys.at(-1)!.midi)).toBe(false);
    expect(keys[0]!.midi).toBe(60);
    expect(keys.at(-1)!.midi).toBe(71);
  });
});

describe('note names', () => {
  it('names middle C as C4', () => {
    expect(noteNameWithOctave(60)).toBe('C4');
    expect(noteNameWithOctave(61)).toBe('C♯4');
  });
});
