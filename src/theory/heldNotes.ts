/**
 * Tracks which notes are held from a stream of raw MIDI messages.
 * Pure and immutable so it is easy to test and to use from React state.
 */

export interface HeldNotesState {
  /** Keys physically down right now. */
  readonly pressed: ReadonlySet<number>;
  /** Keys released while the sustain pedal was down, still ringing. */
  readonly sustained: ReadonlySet<number>;
  readonly pedalDown: boolean;
}

export const EMPTY_HELD: HeldNotesState = {
  pressed: new Set(),
  sustained: new Set(),
  pedalDown: false,
};

export interface HeldNotesOptions {
  /** Honour the sustain pedal (CC 64). */
  useSustain: boolean;
}

const NOTE_OFF = 0x80;
const NOTE_ON = 0x90;
const CONTROL_CHANGE = 0xb0;
const CC_SUSTAIN = 64;
const CC_ALL_SOUND_OFF = 120;
const CC_ALL_NOTES_OFF = 123;

function without(set: ReadonlySet<number>, n: number): Set<number> {
  const next = new Set(set);
  next.delete(n);
  return next;
}

function withNote(set: ReadonlySet<number>, n: number): Set<number> {
  const next = new Set(set);
  next.add(n);
  return next;
}

export function noteOn(state: HeldNotesState, note: number): HeldNotesState {
  if (state.pressed.has(note) && !state.sustained.has(note)) return state;
  return { ...state, pressed: withNote(state.pressed, note), sustained: without(state.sustained, note) };
}

export function noteOff(state: HeldNotesState, note: number, opts: HeldNotesOptions): HeldNotesState {
  if (!state.pressed.has(note)) return state;
  const pressed = without(state.pressed, note);
  const sustained = opts.useSustain && state.pedalDown ? withNote(state.sustained, note) : state.sustained;
  return { ...state, pressed, sustained };
}

export function setPedal(state: HeldNotesState, down: boolean): HeldNotesState {
  if (down === state.pedalDown) return state;
  return { ...state, pedalDown: down, sustained: down ? state.sustained : new Set() };
}

/** Apply one raw MIDI message. Unknown messages leave the state unchanged. */
export function applyMidiMessage(
  state: HeldNotesState,
  data: ArrayLike<number>,
  opts: HeldNotesOptions,
): HeldNotesState {
  const status = data[0];
  if (status === undefined || status >= 0xf0) return state; // system / realtime
  const type = status & 0xf0;
  const d1 = data[1] ?? 0;
  const d2 = data[2] ?? 0;

  switch (type) {
    case NOTE_ON:
      return d2 === 0 ? noteOff(state, d1, opts) : noteOn(state, d1);
    case NOTE_OFF:
      return noteOff(state, d1, opts);
    case CONTROL_CHANGE:
      if (d1 === CC_SUSTAIN) return opts.useSustain ? setPedal(state, d2 >= 64) : state;
      if (d1 === CC_ALL_NOTES_OFF || d1 === CC_ALL_SOUND_OFF) return EMPTY_HELD;
      return state;
    default:
      return state;
  }
}

/** Every note currently sounding (pressed or sustained), ascending. */
export function soundingNotes(state: HeldNotesState): number[] {
  return [...new Set([...state.pressed, ...state.sustained])].sort((a, b) => a - b);
}
