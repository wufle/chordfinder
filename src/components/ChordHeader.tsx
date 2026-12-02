import { describeInKey } from '../theory/describe';
import type { Detection } from '../theory/detect';
import type { MusicalKey } from '../theory/key';
import { ChordSymbol } from './ChordSymbol';
import { ROLE_COLOURS } from './roles';

interface ChordHeaderProps {
  detection: Detection;
  musicalKey: MusicalKey;
  /** False when showing the last chord after the keys were released. */
  live: boolean;
}

/** The chord being held: big lead-sheet name, what it is, and its tones. */
export function ChordHeader({ detection, musicalKey, live }: ChordHeaderProps) {
  switch (detection.kind) {
    case 'none':
      return (
        <div className="chord-header">
          <div className="sym big placeholder">—</div>
          <p className="desc">Play a chord on your keyboard, or click the keys below.</p>
        </div>
      );
    case 'note':
      return (
        <div className="chord-header">
          <div className="sym big">{detection.name}</div>
          <p className="desc">A single note. Add two more to make a chord.</p>
        </div>
      );
    case 'interval':
      return (
        <div className="chord-header">
          <div className="sym big">
            {detection.names[0]}
            <span className="plus">+</span>
            {detection.names[1]}
          </div>
          <p className="desc">{detection.description}</p>
        </div>
      );
    case 'cluster':
      return (
        <div className="chord-header">
          <div className="sym big cluster">{detection.names.join(' ')}</div>
          <p className="desc">These notes don't make a standard chord.</p>
        </div>
      );
    case 'chord':
      return (
        <div className={`chord-header${live ? '' : ' released'}`}>
          <ChordSymbol name={detection.name} className="big" />
          <p className="desc">
            {detection.description} {describeInKey(musicalKey, detection.id)}
          </p>
          <div className="tones">
            {detection.tones.map((t) => (
              <span key={t.pc}>
                <i className="dot" style={{ background: ROLE_COLOURS[t.role] }} />
                {t.name} <span className="muted-inline">{t.label}</span>
              </span>
            ))}
            {detection.alternates.length > 0 && (
              <span className="muted-inline alt">
                Also reads as {detection.alternates.map((a) => a.text).join(', ')}
              </span>
            )}
            {!live && <span className="tag">last played</span>}
          </div>
        </div>
      );
  }
}
