import { describe, expect, it } from 'vitest';
import { applyMidiMessage, EMPTY_HELD, soundingNotes, type HeldNotesState } from './heldNotes';

const SUSTAIN = { useSustain: true };
const NO_SUSTAIN = { useSustain: false };

function play(messages: number[][], opts = SUSTAIN, start: HeldNotesState = EMPTY_HELD) {
  return messages.reduce((s, m) => applyMidiMessage(s, m, opts), start);
}

describe('applyMidiMessage', () => {
  it('adds a note on note-on and removes it on note-off', () => {
    const held = play([[0x90, 60, 100]]);
    expect(soundingNotes(held)).toEqual([60]);
    expect(soundingNotes(play([[0x80, 60, 0]], SUSTAIN, held))).toEqual([]);
  });

  it('treats note-on with velocity 0 as note-off', () => {
    expect(
      soundingNotes(
        play([
          [0x90, 60, 100],
          [0x90, 60, 0],
        ]),
      ),
    ).toEqual([]);
  });

  it('accepts messages on any channel', () => {
    expect(
      soundingNotes(
        play([
          [0x93, 64, 90],
          [0x9f, 67, 90],
        ]),
      ),
    ).toEqual([64, 67]);
  });

  it('returns notes sorted ascending', () => {
    expect(
      soundingNotes(
        play([
          [0x90, 67, 1],
          [0x90, 60, 1],
          [0x90, 64, 1],
        ]),
      ),
    ).toEqual([60, 64, 67]);
  });

  it('ignores note-off for notes that are not held', () => {
    const held = play([[0x90, 60, 100]]);
    expect(applyMidiMessage(held, [0x80, 62, 0], SUSTAIN)).toBe(held);
  });

  it('ignores realtime and system messages', () => {
    const held = play([[0x90, 60, 100]]);
    expect(applyMidiMessage(held, [0xf8], SUSTAIN)).toBe(held);
    expect(applyMidiMessage(held, [0xfe], SUSTAIN)).toBe(held);
    expect(applyMidiMessage(held, [], SUSTAIN)).toBe(held);
  });

  it('keeps released notes sounding while the pedal is down', () => {
    const held = play([
      [0xb0, 64, 127],
      [0x90, 60, 100],
      [0x80, 60, 0],
    ]);
    expect(soundingNotes(held)).toEqual([60]);
    expect(soundingNotes(applyMidiMessage(held, [0xb0, 64, 0], SUSTAIN))).toEqual([]);
  });

  it('keeps physically held notes when the pedal lifts', () => {
    const held = play([
      [0xb0, 64, 127],
      [0x90, 60, 100],
      [0x90, 64, 100],
      [0x80, 60, 0],
      [0xb0, 64, 0],
    ]);
    expect(soundingNotes(held)).toEqual([64]);
  });

  it('re-pressing a sustained note keeps it after the pedal lifts', () => {
    const held = play([
      [0xb0, 64, 127],
      [0x90, 60, 100],
      [0x80, 60, 0],
      [0x90, 60, 100],
      [0xb0, 64, 0],
    ]);
    expect(soundingNotes(held)).toEqual([60]);
  });

  it('ignores the pedal when sustain is turned off', () => {
    const held = play(
      [
        [0xb0, 64, 127],
        [0x90, 60, 100],
        [0x80, 60, 0],
      ],
      NO_SUSTAIN,
    );
    expect(soundingNotes(held)).toEqual([]);
  });

  it('clears everything on all-notes-off', () => {
    const held = play([
      [0x90, 60, 100],
      [0x90, 64, 100],
      [0xb0, 123, 0],
    ]);
    expect(soundingNotes(held)).toEqual([]);
  });
});
