import { useEffect, useRef } from 'react';
import { ALL_INPUTS, type UseMidiResult } from '../midi/useMidi';
import { KEYBOARD_SIZES, type KeyboardSize } from '../theory/keyboardLayout';

interface StatusBarProps {
  midi: UseMidiResult;
  size: KeyboardSize;
  onSize: (size: KeyboardSize) => void;
  useSustain: boolean;
  onSustain: (on: boolean) => void;
  /** View switcher shown beside the brand. */
  nav?: React.ReactNode;
  children?: React.ReactNode;
}

function statusText(midi: UseMidiResult): { text: string; detail: string; tone: 'ok' | 'warn' | 'off' } {
  switch (midi.status) {
    case 'unsupported':
      return {
        text: 'No Web MIDI',
        detail: 'This browser has no Web MIDI. Use Chrome or Edge, or click the keys.',
        tone: 'warn',
      };
    case 'requesting':
      return { text: 'Connecting…', detail: 'Asking the browser for MIDI access.', tone: 'off' };
    case 'denied':
      return {
        text: 'MIDI blocked',
        detail: 'MIDI access is blocked. Allow it in site settings, or click the keys.',
        tone: 'warn',
      };
    case 'ready':
      if (midi.devices.length === 0)
        return { text: 'No keyboard', detail: 'No MIDI keyboard found. Plug one in, or click the keys.', tone: 'off' };
      return {
        text: midi.devices.length === 1 ? midi.devices[0]!.name : `${midi.devices.length} MIDI inputs`,
        detail: 'MIDI keyboard connected.',
        tone: 'ok',
      };
  }
}

export function StatusBar({ midi, size, onSize, useSustain, onSustain, nav, children }: StatusBarProps) {
  const { text, detail, tone } = statusText(midi);
  const menu = useRef<HTMLDetailsElement>(null);

  // Close the keyboard menu on a click outside it or on Escape.
  useEffect(() => {
    const close = (e: Event) => {
      const el = menu.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, []);
  return (
    <header className="bar">
      <div className="bar-left">
        <div className="brand">
          Chord<span>Finder</span>
        </div>
        {nav}
      </div>
      <div className="status">
        <details className="menu" ref={menu}>
          <summary className="pill" title={detail}>
            <i className={`dot ${tone}`} />
            {text}
            <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true">
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </summary>
          <div className="menu-panel">
            <p className="menu-detail">{midi.error ? `${detail} (${midi.error})` : detail}</p>
            {midi.devices.length > 1 && (
              <label className="menu-row">
                MIDI input
                <select value={midi.selectedId} onChange={(e) => midi.select(e.target.value)}>
                  <option value={ALL_INPUTS}>All inputs</option>
                  {midi.devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="menu-row">
              On-screen keys
              <select value={size} onChange={(e) => onSize(Number(e.target.value) as KeyboardSize)}>
                {KEYBOARD_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s} keys
                  </option>
                ))}
              </select>
            </label>
            <label className="menu-row">
              Sustain pedal
              <input type="checkbox" checked={useSustain} onChange={(e) => onSustain(e.target.checked)} />
            </label>
          </div>
        </details>
        {children}
      </div>
    </header>
  );
}
