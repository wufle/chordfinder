import { describe, expect, it } from 'vitest';
import { describeBinding, isBinding, learnFrom, matchButton } from './binding';

const MMC_RECORD = [0xf0, 0x7f, 0x7f, 0x06, 0x06, 0xf7];
const MMC_PLAY = [0xf0, 0x7f, 0x7f, 0x06, 0x02, 0xf7];

describe('learning a button', () => {
  it('learns a controller button', () => {
    expect(learnFrom([0xb0, 117, 127])).toEqual({ kind: 'cc', channel: 0, controller: 117 });
    expect(learnFrom([0xb3, 50, 1])).toEqual({ kind: 'cc', channel: 3, controller: 50 });
  });

  it('learns an MMC transport button', () => {
    expect(learnFrom(MMC_RECORD)).toEqual({ kind: 'mmc', command: 6 });
  });

  it('ignores keys, knobs, wheels, pedals and button releases', () => {
    expect(learnFrom([0x90, 60, 100])).toBeNull(); // a key
    expect(learnFrom([0xb0, 1, 64])).toBeNull(); // mod wheel
    expect(learnFrom([0xb0, 7, 100])).toBeNull(); // volume
    expect(learnFrom([0xb0, 64, 127])).toBeNull(); // sustain pedal
    expect(learnFrom([0xb0, 117, 0])).toBeNull(); // release
    expect(learnFrom([0xb0, 123, 0])).toBeNull(); // all notes off
    expect(learnFrom([0xf8])).toBeNull(); // clock
  });
});

describe('matching a button', () => {
  const cc = { kind: 'cc', channel: 0, controller: 117 } as const;

  it('matches press and release of the learned controller', () => {
    expect(matchButton(cc, [0xb0, 117, 127])).toBe('press');
    expect(matchButton(cc, [0xb0, 117, 0])).toBe('release');
    expect(matchButton(cc, [0xb1, 117, 127])).toBeNull(); // other channel
    expect(matchButton(cc, [0xb0, 118, 127])).toBeNull();
    expect(matchButton(cc, [0x90, 117, 127])).toBeNull();
  });

  it('matches the learned MMC command only', () => {
    const mmc = { kind: 'mmc', command: 6 } as const;
    expect(matchButton(mmc, MMC_RECORD)).toBe('press');
    expect(matchButton(mmc, MMC_PLAY)).toBeNull();
  });

  it('describes and validates bindings', () => {
    expect(describeBinding(cc)).toBe('Controller 117, channel 1');
    expect(describeBinding({ kind: 'mmc', command: 6 })).toBe('Transport “record” button');
    expect(isBinding(cc)).toBe(true);
    expect(isBinding(null)).toBe(true);
    expect(isBinding({ kind: 'cc' })).toBe(false);
  });
});
