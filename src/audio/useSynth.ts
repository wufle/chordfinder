import { useEffect, useState } from 'react';
import { usePersistentState } from '../usePersistentState';
import { synth } from './synth';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isVolume = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;

/**
 * Sound settings plus the browser's autoplay state. Audio unlocks on the
 * first click or key press anywhere on the page (MIDI input doesn't count).
 */
export function useSynth() {
  const [soundOn, setSoundOn] = usePersistentState('chordfinder.sound', true, isBool);
  const [volume, setVolume] = usePersistentState('chordfinder.volume', 0.7, isVolume);
  const [suspended, setSuspended] = useState(synth.suspended);

  useEffect(() => synth.onStateChange(() => setSuspended(synth.suspended)), []);

  useEffect(() => {
    synth.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (!soundOn) {
      synth.allNotesOff();
      synth.stopScheduled();
      return;
    }
    const unlock = () => {
      synth.unlock();
      setSuspended(synth.suspended);
    };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    return () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
  }, [soundOn]);

  return { soundOn, setSoundOn, volume, setVolume, suspended };
}

export type SynthSettings = ReturnType<typeof useSynth>;
