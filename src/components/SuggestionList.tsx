import { formatChord } from '../theory/chordName';
import type { MusicalKey } from '../theory/key';
import type { Suggestion } from '../theory/suggest';
import { ChordSymbol } from './ChordSymbol';

interface SuggestionListProps {
  suggestions: Suggestion[];
  musicalKey: MusicalKey;
  selected: string | null;
  onHover: (s: Suggestion | null) => void;
  onSelect: (s: Suggestion) => void;
}

/** "Where to go next": each row previews on hover, pins on click. */
export function SuggestionList({ suggestions, musicalKey, selected, onHover, onSelect }: SuggestionListProps) {
  if (suggestions.length === 0) {
    return <p className="next-empty">Play a chord to see where to go next.</p>;
  }
  return (
    <ul className="next" onMouseLeave={() => onHover(null)}>
      {suggestions.map((s) => (
        <li key={s.text}>
          <button
            type="button"
            className={`next-row${selected === s.text ? ' selected' : ''}`}
            onMouseEnter={() => onHover(s)}
            onFocus={() => onHover(s)}
            onBlur={() => onHover(null)}
            onClick={() => onSelect(s)}
            aria-pressed={selected === s.text}
          >
            <ChordSymbol name={formatChord(s.id, musicalKey)} className="row-sym" />
            <span className="roman">{s.roman}</span>
            <span className="why">{s.reason}</span>
            <span className={`chip chip-${s.tag.replace(' ', '-')}`}>{s.tag}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
