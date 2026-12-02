import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChordHeader } from './components/ChordHeader';
import { KeyPicker } from './components/KeyPicker';
import { Keyboard } from './components/Keyboard';
import { PreviewHeader } from './components/PreviewHeader';
import { ROLE_COLOURS } from './components/roles';
import { StatusBar } from './components/StatusBar';
import { SuggestionList } from './components/SuggestionList';
import { cellKey, Wheel, type CellState } from './components/Wheel';
import { useMidi } from './midi/useMidi';
import { chordPitchClasses, formatChord, type ChordId } from './theory/chordName';
import { describeInKey, describeMoves, fifthsDistance } from './theory/describe';
import { detectChord } from './theory/detect';
import { chordQuality, romanNumeral, tonicPc } from './theory/harmony';
import { applyMidiMessage, EMPTY_HELD, setPedal, soundingNotes } from './theory/heldNotes';
import { DEFAULT_KEY, keyLabel, MAJOR_TONICS, MINOR_TONICS, prettyAccidentals, spellPitchClass, type MusicalKey } from './theory/key';
import { KEYBOARD_RANGES, KEYBOARD_SIZES, type KeyboardSize } from './theory/keyboardLayout';
import { guessKey } from './theory/keyGuess';
import { noteNameWithOctave, pitchClass } from './theory/notes';
import { suggestNext, type Suggestion } from './theory/suggest';
import { closestVoicing, voiceMoves } from './theory/voicing';
import { usePersistentState } from './usePersistentState';
import { useSettledNotes } from './useSettledNotes';

const isSize = (v: unknown): v is KeyboardSize => KEYBOARD_SIZES.includes(v as KeyboardSize);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isKeyOrNull = (v: unknown): v is MusicalKey | null => {
  if (v === null) return true;
  if (typeof v !== 'object') return false;
  const k = v as MusicalKey;
  return (
    (k.mode === 'major' && (MAJOR_TONICS as readonly string[]).includes(k.tonic)) ||
    (k.mode === 'minor' && (MINOR_TONICS as readonly string[]).includes(k.tonic))
  );
};

const HISTORY_LENGTH = 16;
const STEP_WORDS = ['same root', 'one step', 'two steps', 'three steps', 'four steps', 'five steps', 'six steps'];

interface Preview {
  id: ChordId;
  reason?: string;
}

const sameChord = (a: ChordId, b: ChordId) =>
  pitchClass(a.rootPc) === pitchClass(b.rootPc) && chordQuality(a.type) === chordQuality(b.type);

export function App() {
  const [size, setSize] = usePersistentState<KeyboardSize>('chordfinder.size', 61, isSize);
  const [useSustain, setUseSustain] = usePersistentState('chordfinder.sustain', true, isBool);
  const [pickedKey, setPickedKey] = usePersistentState<MusicalKey | null>('chordfinder.key', null, isKeyOrNull);
  const [held, setHeld] = useState(EMPTY_HELD);
  const [clicked, setClicked] = useState<ReadonlySet<number>>(new Set());
  const [history, setHistory] = useState<ChordId[]>([]);
  const [lastChordNotes, setLastChordNotes] = useState<readonly number[]>([]);
  const [hovered, setHovered] = useState<Preview | null>(null);
  const [pinned, setPinned] = useState<Preview | null>(null);

  // ---- MIDI in ----
  const sustainRef = useRef(useSustain);
  sustainRef.current = useSustain;
  const onMessage = useCallback((data: Uint8Array) => {
    setHeld((s) => applyMidiMessage(s, data, { useSustain: sustainRef.current }));
  }, []);
  const midi = useMidi(onMessage);

  const onSustain = (on: boolean) => {
    setUseSustain(on);
    if (!on) setHeld((s) => setPedal(s, false));
  };

  const toggleClicked = (note: number) =>
    setClicked((prev) => {
      const next = new Set(prev);
      if (next.has(note)) next.delete(note);
      else next.add(note);
      return next;
    });

  const sounding = useMemo(
    () => [...new Set([...soundingNotes(held), ...clicked])].sort((a, b) => a - b),
    [held, clicked],
  );
  const settled = useSettledNotes(sounding);

  // ---- key ----
  const guess = useMemo(() => guessKey(history), [history]);
  const key = pickedKey ?? guess?.key ?? DEFAULT_KEY;

  // ---- detection ----
  const liveDetection = useMemo(() => detectChord(settled, key), [settled, key]);
  useEffect(() => {
    if (liveDetection.kind !== 'chord') return;
    setLastChordNotes(settled);
    const id = liveDetection.id;
    setHistory((h) => {
      const last = h.at(-1);
      if (last && last.rootPc === id.rootPc && last.type === id.type) return h;
      return [...h, { rootPc: id.rootPc, type: id.type }].slice(-HISTORY_LENGTH);
    });
    // Playing the previewed chord completes the preview.
    setPinned((p) => (p && sameChord(p.id, id) ? null : p));
    // Record once per settled chord, not when the key (and so the spelling) changes.
  }, [settled]);

  const live = settled.length > 0;
  const shown = live ? liveDetection : detectChord(lastChordNotes, key);
  const current = shown.kind === 'chord' ? shown : null;

  // Colour keys by chord-tone role as soon as they're pressed.
  const keyColours = useMemo(() => {
    const d = detectChord(sounding, key);
    const map = new Map<number, string>();
    if (d.kind !== 'chord') return map;
    for (const n of sounding) {
      const tone = d.tones.find((t) => t.pc === pitchClass(n));
      if (tone) map.set(n, ROLE_COLOURS[tone.role]);
    }
    return map;
  }, [sounding, key]);

  // ---- suggestions ----
  const currentId = current ? `${current.id.rootPc}:${current.id.type}` : '';
  const suggestions = useMemo(
    () => (current ? suggestNext(current.id, key) : []),
    [currentId, key], // current is rebuilt each render; its identity is root + type
  );

  // ---- preview ----
  const preview = hovered ?? pinned;
  const voicingBasis = sounding.length > 0 ? sounding : lastChordNotes;
  const previewNotes = useMemo(
    () => (preview ? closestVoicing(voicingBasis, chordPitchClasses(preview.id)) : []),
    [preview, voicingBasis],
  );
  const ghost = useMemo(() => new Set(previewNotes), [previewNotes]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(null);
        setHovered(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pickSuggestion = (s: Suggestion) =>
    setPinned((p) => (p && sameChord(p.id, s.id) && p.id.type === s.id.type ? null : { id: s.id, reason: s.reason }));
  const pickWheel = (id: ChordId) => {
    const fromList = suggestions.find((s) => sameChord(s.id, id));
    setPinned(fromList ? { id: fromList.id, reason: fromList.reason } : { id });
  };

  // ---- wheel ----
  const wheelStates = useMemo(() => {
    const m = new Map<string, CellState>();
    const set = (id: ChordId, st: CellState) => {
      const k = cellKey(id);
      if (k) m.set(k, st);
    };
    suggestions
      .filter((s) => s.tag !== 'tension' && s.tag !== 'colour')
      .slice(0, 5)
      .forEach((s) => set(s.id, chordQuality(s.id.type) === 'minor' ? 'near' : 'strong'));
    if (current) set(current.id, 'current');
    set({ rootPc: tonicPc(key), type: key.mode === 'major' ? 'M' : 'm' }, 'home');
    if (preview) set(preview.id, 'target');
    return m;
  }, [suggestions, current, key, preview]);

  const previewName = preview ? formatChord(preview.id, key) : null;
  const centre: [string, string] =
    preview && current
      ? [`${current.name.text} to ${previewName!.text}`, STEP_WORDS[fifthsDistance(current.id.rootPc, preview.id.rootPc)]!]
      : ['Key of', keyLabel(key)];

  const lit = useMemo(() => new Set(sounding), [sounding]);
  const { low, high } = KEYBOARD_RANGES[size];
  const outOfRange = sounding.filter((n) => n < low || n > high);
  const spellMidi = (n: number) => prettyAccidentals(spellPitchClass(n, key));
  const selectedText = pinned ? formatChord(pinned.id, key).text : null;

  return (
    <div className="app">
      <StatusBar midi={midi} size={size} onSize={setSize} useSustain={useSustain} onSustain={onSustain}>
        <KeyPicker current={key} picked={pickedKey} source={guess ? 'detected' : 'default'} onPick={setPickedKey} />
      </StatusBar>

      <main className="stage">
        <div className="wheel-col">
          <Wheel musicalKey={key} states={wheelStates} centre={centre} size={400} onPick={pickWheel} />
        </div>
        <div className="info">
          {preview && previewName ? (
            <PreviewHeader
              from={current?.name ?? null}
              to={previewName}
              reason={preview.reason ?? describeInKey(key, preview.id)}
              moves={voicingBasis.length > 0 ? describeMoves(voiceMoves(voicingBasis, previewNotes), key) : []}
            />
          ) : (
            <ChordHeader detection={shown} musicalKey={key} live={live} />
          )}
          <div className="next-label">
            Where to go next
            {current && <span className="roman-current">{romanNumeral(key, current.id)} in {keyLabel(key)}</span>}
          </div>
          <SuggestionList
            suggestions={suggestions}
            musicalKey={key}
            selected={selectedText}
            onHover={(s) => setHovered(s ? { id: s.id, reason: s.reason } : null)}
            onSelect={pickSuggestion}
          />
        </div>
      </main>

      <div className="kb-legend">
        {preview && previewName ? (
          <>
            <span>
              <i className="dot" style={{ background: 'var(--root)' }} />
              Holding now
            </span>
            <span>
              <i className="dot dashed" />
              Play next
            </span>
            <span>
              <i className="dot keep" />
              Keep holding
            </span>
            <span className="right">
              Play {previewName.text} to move on{pinned ? ' · Esc to close' : ''}
            </span>
          </>
        ) : (
          <>
            {outOfRange.length > 0 && (
              <span className="warn">
                {outOfRange.map(noteNameWithOctave).join(', ')} {outOfRange.length === 1 ? 'is' : 'are'} outside the{' '}
                {size}-key range. Pick a bigger keyboard size above.
              </span>
            )}
            {clicked.size > 0 && (
              <button type="button" className="pill button right" onClick={() => setClicked(new Set())}>
                Clear clicked notes
              </button>
            )}
          </>
        )}
      </div>

      <Keyboard low={low} high={high} lit={lit} colours={keyColours} ghost={ghost} label={spellMidi} onToggle={toggleClicked} />
    </div>
  );
}

