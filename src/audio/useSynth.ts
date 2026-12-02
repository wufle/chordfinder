import { useEffect, useState } from 'react';
import { usePersistentState } from '../usePersistentState';
import { synth } from './synth';
import { isVoiceId, type VoiceId } from './voices';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isVolume = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;

/**
 * Sound settings plus the browser's autoplay state. Audio unlocks on the
 * first click or key press anywhere on the page (MIDI input doesn't count).
 */
export function useSynth() {
  const [soundOn, setSoundOn] = usePersistentState('chordfinder.sound', true, isBool);
  const [volume, setVolume] = usePersistentState('chordfinder.volume', 0.7, isVolume);
  const [voice, setVoiceState] = usePersistentState<VoiceId>('chordfinder.voice', 'epiano', isVoiceId);
  const [suspended, setSuspended] = useState(synth.suspended);

  useEffect(() => {
    synth.setVoice(voice);
  }, [voice]);

  /** Switch instrument and play a short C major chord so you hear it. */
  const setVoice = (id: VoiceId) => {
    setVoiceState(id);
    synth.setVoice(id);
    synth.unlock();
    synth.stopScheduled();
    synth.playChord([60, 64, 67, 72], 1);
  };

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
    // iPhones and iPads only allow audio from some gestures (touchend, click), so listen to all.
    const events = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
    events.forEach((e) => window.addEventListener(e, unlock, true));
    return () => events.forEach((e) => window.removeEventListener(e, unlock, true));
  }, [soundOn]);

  return { soundOn, setSoundOn, volume, setVolume, voice, setVoice, suspended };
}

export type SynthSettings = ReturnType<typeof useSynth>;
