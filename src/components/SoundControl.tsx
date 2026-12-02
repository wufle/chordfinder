import type { SynthSettings } from '../audio/useSynth';

/** Sound on/off with volume; asks for a click while the browser blocks audio. */
export function SoundControl({ sound }: { sound: SynthSettings }) {
  const { soundOn, setSoundOn, volume, setVolume, suspended } = sound;
  const needsClick = soundOn && suspended;
  return (
    <span className={`pill sound${needsClick ? ' attention' : ''}`}>
      <label className="toggle-inline" title="Play notes through the app (for keyboards without their own speakers)">
        <input type="checkbox" checked={soundOn} onChange={(e) => setSoundOn(e.target.checked)} />
        {needsClick ? 'Click to enable sound' : 'Sound'}
      </label>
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
