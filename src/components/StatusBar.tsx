import { useEffect, useRef, useState } from 'react';
import { describeBinding, type ButtonBinding } from '../midi/binding';
import { ALL_INPUTS, type UseMidiResult } from '../midi/useMidi';
import { KEYBOARD_SIZES, type KeyboardChoice, type KeyboardSize } from '../theory/keyboardLayout';

interface StatusBarProps {
  midi: UseMidiResult;
  size: KeyboardChoice;
  onSize: (size: KeyboardChoice) => void;
  useSustain: boolean;
  onSustain: (on: boolean) => void;
  /** Learning the keyboard's record button. */
  recordButton: {
    binding: ButtonBinding | null;
    learning: boolean;
    setLearning: (on: boolean) => void;
    forget: () => void;
  };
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

export function StatusBar({ midi, size, onSize, useSustain, onSustain, recordButton, nav, children }: StatusBarProps) {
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
              <select
                value={size}
                onChange={(e) => onSize(e.target.value === 'auto' ? 'auto' : (Number(e.target.value) as KeyboardSize))}
              >
                <option value="auto">Fit the screen</option>
                {KEYBOARD_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s} keys
                  </option>
                ))}
              </select>
            </label>
            <RecordButtonRow midi={midi} rb={recordButton} />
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

/** "Record button" setting: learn which message the keyboard's record button sends. */
function RecordButtonRow({ midi, rb }: { midi: UseMidiResult; rb: StatusBarProps['recordButton'] }) {
  const [waitedLong, setWaitedLong] = useState(false);
  useEffect(() => {
    setWaitedLong(false);
    if (!rb.learning) return;
    const t = setTimeout(() => setWaitedLong(true), 5000);
    return () => clearTimeout(t);
  }, [rb.learning]);

  return (
    <div className="menu-block">
      <div className="menu-row">
        Record button
        {rb.learning ? (
          <button type="button" className="mini" onClick={() => rb.setLearning(false)}>
            Cancel
          </button>
        ) : (
          <button
            type="button"
            className="mini"
            onClick={() => rb.setLearning(true)}
            disabled={midi.devices.length === 0}
            title={midi.devices.length === 0 ? 'Connect a MIDI keyboard first' : undefined}
          >
            {rb.binding ? 'Learn again' : 'Learn'}
          </button>
        )}
      </div>
      <p className="menu-detail">
        {rb.learning
          ? 'Press the record button on your keyboard now…'
          : rb.binding
            ? `${describeBinding(rb.binding)} turns recording on and off.`
            : 'Use a button on your keyboard to turn recording on and off.'}
        {!rb.learning && rb.binding && (
          <>
            {' '}
            <button type="button" className="linkish" onClick={rb.forget}>
              Forget
            </button>
          </>
        )}
      </p>
      {rb.learning && waitedLong && !midi.sysex && (
        <p className="menu-detail">
          Nothing yet? Some keyboards send this button as a system message, which the browser needs permission for.{' '}
          <button type="button" className="linkish" onClick={midi.enableSysex}>
            Allow system messages
          </button>
        </p>
      )}
    </div>
  );
}
