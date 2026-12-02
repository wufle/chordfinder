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

function statusText(midi: UseMidiResult): { text: string; tone: 'ok' | 'warn' | 'off' } {
  switch (midi.status) {
    case 'unsupported':
      return { text: 'Web MIDI not supported. Use Chrome or Edge, or click the keys', tone: 'warn' };
    case 'requesting':
      return { text: 'Asking for MIDI access…', tone: 'off' };
    case 'denied':
      return { text: 'MIDI access blocked. Allow it in site settings, or click the keys', tone: 'warn' };
    case 'ready':
      if (midi.devices.length === 0)
        return { text: 'No MIDI keyboard found. Plug one in, or click the keys', tone: 'off' };
      return {
        text: midi.devices.length === 1 ? 'MIDI keyboard connected' : `${midi.devices.length} MIDI inputs connected`,
        tone: 'ok',
      };
  }
}

export function StatusBar({ midi, size, onSize, useSustain, onSustain, nav, children }: StatusBarProps) {
  const { text, tone } = statusText(midi);
  return (
    <header className="bar">
      <div className="bar-left">
        <div className="brand">
          Chord<span>Finder</span>
        </div>
        {nav}
      </div>
      <div className="status">
        <span className="status-text" title={midi.error ?? undefined}>
          <i className={`dot ${tone}`} />
          {text}
        </span>
        {midi.devices.length > 1 && (
          <label className="pill">
            <span className="sr-only">MIDI input</span>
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
        {midi.devices.length === 1 && <span className="pill">{midi.devices[0]!.name}</span>}
        <label className="pill">
          <select
            value={size}
            onChange={(e) => onSize(Number(e.target.value) as KeyboardSize)}
            aria-label="Keyboard size"
          >
            {KEYBOARD_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} keys
              </option>
            ))}
          </select>
        </label>
        <label className="pill toggle">
          <input type="checkbox" checked={useSustain} onChange={(e) => onSustain(e.target.checked)} />
          Sustain pedal
        </label>
        {children}
      </div>
    </header>
  );
}
