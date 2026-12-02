import type { SynthSettings } from '../audio/useSynth';
import { VOICE_IDS, VOICES, type VoiceId } from '../audio/voices';

/** Sound on/off with volume; asks for a click while the browser blocks audio. */
export function SoundControl({ sound }: { sound: SynthSettings }) {
  const { soundOn, setSoundOn, volume, setVolume, voice, setVoice, suspended } = sound;
  const needsClick = soundOn && suspended;
  return (
    <span className={`pill sound${needsClick ? ' attention' : ''}`}>
      <label className="toggle-inline" title="Play notes through the app (for keyboards without their own speakers)">
        <input type="checkbox" checked={soundOn} onChange={(e) => setSoundOn(e.target.checked)} />
        {needsClick ? 'Click to enable sound' : 'Sound'}
      </label>
      {soundOn && (
        <select value={voice} onChange={(e) => setVoice(e.target.value as VoiceId)} aria-label="Instrument">
          {VOICE_IDS.map((id) => (
            <option key={id} value={id}>
              {VOICES[id].label}
            </option>
          ))}
        </select>
      )}
      {soundOn && !suspended && (
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          aria-label="Volume"
        />
      )}
    </span>
  );
}
