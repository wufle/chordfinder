import { describe, expect, it } from 'vitest';
import { autoSize, KEYBOARD_RANGES, KEYBOARD_SIZES, layoutKeyboard, visibleRange } from './keyboardLayout';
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

describe('visibleRange', () => {
  it('picks a size that fits the screen', () => {
    expect(autoSize(1280)).toBe(61);
    expect(autoSize(820)).toBe(49);
    expect(autoSize(600)).toBe(37);
    expect(autoSize(390)).toBe(25);
  });

  it('centres a small automatic keyboard on the chord area (F3–F5)', () => {
    expect(visibleRange('auto', 390, 0)).toMatchObject({ low: 53, high: 77, size: 25 });
  });

  it('uses a chosen size as is', () => {
    expect(visibleRange(88, 390, 0)).toMatchObject({ low: 21, high: 108, canShiftDown: false, canShiftUp: false });
  });

  it('shifts by octaves and stays on the piano', () => {
    expect(visibleRange(25, 1280, 1)).toMatchObject({ low: 60, high: 84 });
    expect(visibleRange(25, 1280, -2)).toMatchObject({ low: 24, high: 48 });
    expect(visibleRange(25, 1280, -9)).toMatchObject({ low: 24, high: 48, canShiftDown: false });
    expect(visibleRange(25, 1280, 9)).toMatchObject({ low: 84, high: 108, canShiftUp: false });
  });
});
