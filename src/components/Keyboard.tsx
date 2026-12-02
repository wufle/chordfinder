import { useMemo } from 'react';
import { layoutKeyboard } from '../theory/keyboardLayout';
import { noteName, noteNameWithOctave } from '../theory/notes';

interface KeyboardProps {
  low: number;
  high: number;
  /** Notes to light up. */
  lit: ReadonlySet<number>;
  /** Colour per lit note; defaults to the root colour. */
  colours?: ReadonlyMap<number, string>;
  /** Preview: keys to play next, drawn as dashed outlines. */
  ghost?: ReadonlySet<number>;
  /** Labels per note (spelled for the key); falls back to sharps. */
  label?: (midi: number) => string;
  /** Click fallback for playing without a MIDI device. */
  onToggle: (midi: number) => void;
}

export function Keyboard({ low, high, lit, colours, ghost, label = noteName, onToggle }: KeyboardProps) {
  const keys = useMemo(() => layoutKeyboard(low, high), [low, high]);
  const whites = keys.filter((k) => !k.black);
  const blacks = keys.filter((k) => k.black);

  const renderKey = (k: (typeof keys)[number]) => {
    const on = lit.has(k.midi);
    const next = ghost?.has(k.midi) ?? false;
    const colour = colours?.get(k.midi) ?? 'var(--root)';
    return (
      <button
        key={k.midi}
        type="button"
        className={`key ${k.black ? 'black' : 'white'}${on ? ' lit' : ''}${next ? (on ? ' keep' : ' ghost') : ''}`}
        style={{
          left: `${k.left * 100}%`,
          width: `${k.width * 100}%`,
          ...(on ? ({ '--c': colour } as React.CSSProperties) : {}),
        }}
        aria-label={noteNameWithOctave(k.midi)}
        aria-pressed={on}
        title={noteNameWithOctave(k.midi)}
        onPointerDown={(e) => {
          e.preventDefault();
          onToggle(k.midi);
        }}
      >
        {(on || next) && <span className="lbl">{label(k.midi)}</span>}
        {!on && !next && !k.black && k.midi % 12 === 0 && (
          <span className="lbl octave">{noteNameWithOctave(k.midi)}</span>
        )}
      </button>
    );
  };

  return (
    <div className="kb" role="group" aria-label="Keyboard">
      <div className="kb-keys">
        {whites.map(renderKey)}
        {blacks.map(renderKey)}
      </div>
      <div className="felt" />
    </div>
  );
}
