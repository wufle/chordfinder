import { useCallback, useMemo, useRef, useState } from 'react';
import { Keyboard } from './components/Keyboard';
import { StatusBar } from './components/StatusBar';
import { useMidi } from './midi/useMidi';
import { applyMidiMessage, EMPTY_HELD, setPedal, soundingNotes } from './theory/heldNotes';
import { KEYBOARD_RANGES, KEYBOARD_SIZES, type KeyboardSize } from './theory/keyboardLayout';
import { noteName, noteNameWithOctave } from './theory/notes';
import { usePersistentState } from './usePersistentState';

const isSize = (v: unknown): v is KeyboardSize => KEYBOARD_SIZES.includes(v as KeyboardSize);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

export function App() {
  const [size, setSize] = usePersistentState<KeyboardSize>('chordfinder.size', 61, isSize);
  const [useSustain, setUseSustain] = usePersistentState('chordfinder.sustain', true, isBool);
  const [held, setHeld] = useState(EMPTY_HELD);
  const [clicked, setClicked] = useState<ReadonlySet<number>>(new Set());

  const sustainRef = useRef(useSustain);
  sustainRef.current = useSustain;

  const onMessage = useCallback((data: Uint8Array) => {
    setHeld((s) => applyMidiMessage(s, data, { useSustain: sustainRef.current }));
  }, []);
  const midi = useMidi(onMessage);

  const onSustain = (on: boolean) => {
    setUseSustain(on);
    if (!on) setHeld((s) => setPedal(s, false));
  };

  const toggleClicked = (note: number) =>
    setClicked((prev) => {
      const next = new Set(prev);
      if (next.has(note)) next.delete(note);
      else next.add(note);
      return next;
    });

  const sounding = useMemo(
    () => [...new Set([...soundingNotes(held), ...clicked])].sort((a, b) => a - b),
    [held, clicked],
  );
  const lit = useMemo(() => new Set(sounding), [sounding]);

  const { low, high } = KEYBOARD_RANGES[size];
  const outOfRange = sounding.filter((n) => n < low || n > high);

  return (
    <div className="app">
      <StatusBar midi={midi} size={size} onSize={setSize} useSustain={useSustain} onSustain={onSustain} />

      <main className="now">
        {sounding.length === 0 ? (
          <>
            <div className="sym placeholder">—</div>
            <p className="muted">Play some notes on your keyboard, or click the keys below.</p>
          </>
        ) : (
          <>
            <div className="sym notes">{sounding.map((n) => noteName(n)).join(' ')}</div>
            <p className="muted">
              {sounding.map(noteNameWithOctave).join(', ')}
              {held.pedalDown && useSustain && <span className="tag">pedal down</span>}
            </p>
          </>
        )}
        {outOfRange.length > 0 && (
          <p className="warn">
            {outOfRange.map(noteNameWithOctave).join(', ')} {outOfRange.length === 1 ? 'is' : 'are'} outside the{' '}
            {size}-key range. Pick a bigger keyboard size above.
          </p>
        )}
        {clicked.size > 0 && (
          <button type="button" className="pill button" onClick={() => setClicked(new Set())}>
            Clear clicked notes
          </button>
        )}
      </main>

      <Keyboard low={low} high={high} lit={lit} onToggle={toggleClicked} />
    </div>
  );
}
