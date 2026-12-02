import { useEffect, useRef, useState } from 'react';

export type MidiStatus = 'unsupported' | 'requesting' | 'denied' | 'ready';

export interface MidiDevice {
  id: string;
  name: string;
}

export const ALL_INPUTS = 'all';

export interface UseMidiResult {
  status: MidiStatus;
  error: string | null;
  devices: MidiDevice[];
  /** A device id, or ALL_INPUTS to listen to every connected input. */
  selectedId: string;
  select: (id: string) => void;
  /** True when system-exclusive messages (e.g. MMC transport buttons) are received. */
  sysex: boolean;
  /** Ask the browser for system-exclusive access. */
  enableSysex: () => void;
}

const STORAGE_KEY = 'chordfinder.midiDevice';
const SYSEX_KEY = 'chordfinder.midiSysex';

function readStored(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ALL_INPUTS;
  } catch {
    return ALL_INPUTS;
  }
}

function listInputs(access: MIDIAccess): MidiDevice[] {
  const devices: MidiDevice[] = [];
  access.inputs.forEach((input) => {
    if (input.state === 'connected') devices.push({ id: input.id, name: input.name ?? 'MIDI input' });
  });
  return devices;
}

/**
 * Connects to Web MIDI, tracks plugged-in inputs and forwards raw messages
 * from the selected input (or all inputs) to `onMessage`.
 */
export function useMidi(onMessage: (data: Uint8Array) => void): UseMidiResult {
  const supported = typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
  const [status, setStatus] = useState<MidiStatus>(supported ? 'requesting' : 'unsupported');
  const [error, setError] = useState<string | null>(null);
  const [access, setAccess] = useState<MIDIAccess | null>(null);
  const [devices, setDevices] = useState<MidiDevice[]>([]);
  const [selectedId, setSelectedId] = useState<string>(readStored);

  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  // System-exclusive messages (needed for some transport buttons) need extra
  // permission; once granted, ask for it again on later visits.
  const [sysex, setSysex] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SYSEX_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // Request access once (and again if system messages are switched on).
  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    const connect = (withSysex: boolean): Promise<void> =>
      navigator.requestMIDIAccess({ sysex: withSysex }).then(
        (a) => {
          if (cancelled) return;
          setAccess(a);
          setDevices(listInputs(a));
          setStatus('ready');
        },
        (e: unknown) => {
          if (cancelled) return;
          // Refused system messages: fall back to plain MIDI.
          if (withSysex) {
            setSysex(false);
            return connect(false);
          }
          setError(e instanceof Error ? e.message : String(e));
          setStatus('denied');
        },
      );
    void connect(sysex);
    return () => {
      cancelled = true;
    };
  }, [supported, sysex]);

  const enableSysex = () => {
    try {
      localStorage.setItem(SYSEX_KEY, 'true');
    } catch {
      /* ignore */
    }
    setSysex(true);
  };

  // Keep the device list current as keyboards are plugged and unplugged.
  useEffect(() => {
    if (!access) return;
    const refresh = () => setDevices(listInputs(access));
    access.addEventListener('statechange', refresh);
    return () => access.removeEventListener('statechange', refresh);
  }, [access]);

  // A remembered device that isn't plugged in falls back to all inputs.
  const effectiveId = devices.some((d) => d.id === selectedId) ? selectedId : ALL_INPUTS;

  // Listen to the chosen input(s). Re-run when the device list changes so a
  // re-plugged keyboard is picked up again.
  useEffect(() => {
    if (!access) return;
    const handler = (e: MIDIMessageEvent) => {
      if (e.data) onMessageRef.current(e.data);
    };
    const listening: MIDIInput[] = [];
    access.inputs.forEach((input) => {
      if (effectiveId === ALL_INPUTS || input.id === effectiveId) {
        input.addEventListener('midimessage', handler);
        listening.push(input);
      }
    });
    return () => listening.forEach((input) => input.removeEventListener('midimessage', handler));
  }, [access, devices, effectiveId]);

  const select = (id: string) => {
    setSelectedId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage unavailable; selection just won't persist */
    }
  };

  return { status, error, devices, selectedId: effectiveId, select, sysex, enableSysex };
}
