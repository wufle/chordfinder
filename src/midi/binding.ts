/**
 * "MIDI learn" for a hardware button (e.g. the record button on a keyboard).
 * Keyboards send transport buttons either as a Control Change or as an MMC
 * (MIDI Machine Control) system-exclusive message.
 */

export type ButtonBinding = { kind: 'cc'; channel: number; controller: number } | { kind: 'mmc'; command: number };

/** Controllers that are knobs, wheels or pedals, never buttons worth learning. */
const CONTINUOUS = new Set([0, 1, 2, 4, 5, 6, 7, 8, 10, 11, 32, 38, 64, 65, 66, 67, 68, 69, 98, 99, 100, 101]);

/** MMC commands with friendly names. */
const MMC_NAMES: Record<number, string> = {
  1: 'stop',
  2: 'play',
  3: 'deferred play',
  4: 'fast forward',
  5: 'rewind',
  6: 'record',
  7: 'record exit',
  9: 'pause',
};

function parseMmc(data: ArrayLike<number>): number | null {
  // F0 7F <device> 06 <command> F7
  if (data[0] === 0xf0 && data[1] === 0x7f && data[3] === 0x06 && typeof data[4] === 'number') return data[4];
  return null;
}

/** If this message looks like a button press, the binding it would make. */
export function learnFrom(data: ArrayLike<number>): ButtonBinding | null {
  const mmc = parseMmc(data);
  if (mmc !== null) return { kind: 'mmc', command: mmc };
  const status = data[0] ?? 0;
  if ((status & 0xf0) !== 0xb0) return null;
  const controller = data[1] ?? 0;
  const value = data[2] ?? 0;
  if (CONTINUOUS.has(controller) || controller >= 120 || value === 0) return null;
  return { kind: 'cc', channel: status & 0x0f, controller };
}

/** 'press' when this message is the bound button going down, 'release' when it comes up. */
export function matchButton(binding: ButtonBinding, data: ArrayLike<number>): 'press' | 'release' | null {
  if (binding.kind === 'mmc') {
    const mmc = parseMmc(data);
    // Record buttons often send "record" then "record exit"; both count as one toggle press.
    if (mmc === binding.command) return 'press';
    return null;
  }
  const status = data[0] ?? 0;
  if ((status & 0xf0) !== 0xb0 || (status & 0x0f) !== binding.channel || data[1] !== binding.controller) return null;
  return (data[2] ?? 0) > 0 ? 'press' : 'release';
}

export function describeBinding(b: ButtonBinding): string {
  if (b.kind === 'mmc') return `Transport “${MMC_NAMES[b.command] ?? `command ${b.command}`}” button`;
  return `Controller ${b.controller}, channel ${b.channel + 1}`;
}

export function isBinding(v: unknown): v is ButtonBinding | null {
  if (v === null) return true;
  if (typeof v !== 'object') return false;
  const b = v as ButtonBinding;
  if (b.kind === 'mmc') return typeof b.command === 'number';
  return b.kind === 'cc' && typeof b.channel === 'number' && typeof b.controller === 'number';
}
