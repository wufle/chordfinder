import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { synth } from './audio/synth';
import { usePlayer } from './audio/usePlayer';
import { useSynth } from './audio/useSynth';
import { ProgressionView } from './components/ProgressionView';
import { SoundControl } from './components/SoundControl';
import { StylePicker } from './components/StylePicker';
import { ChordHeader } from './components/ChordHeader';
import { KeyPicker } from './components/KeyPicker';
import { Keyboard } from './components/Keyboard';
import { PreviewHeader } from './components/PreviewHeader';
import { ROLE_COLOURS } from './components/roles';
import { StatusBar } from './components/StatusBar';
import { SuggestionList } from './components/SuggestionList';
import { cellKey, Wheel, type CellState } from './components/Wheel';
import { useMidi } from './midi/useMidi';
import { isBinding, learnFrom, matchButton, type ButtonBinding } from './midi/binding';
import { chordPitchClasses, formatChord, type ChordId } from './theory/chordName';
import { describeInKey, describeMoves, fifthsDistance } from './theory/describe';
import { plainDescription, plainReason } from './theory/plain';
import { detectChord } from './theory/detect';
import { chordQuality, romanNumeral, tonicPc } from './theory/harmony';
import { applyMidiMessage, EMPTY_HELD, setPedal, soundingNotes, type HeldNotesState } from './theory/heldNotes';
import {
  DEFAULT_KEY,
  keyLabel,
  MAJOR_TONICS,
  MINOR_TONICS,
  prettyAccidentals,
  spellPitchClass,
  type MusicalKey,
} from './theory/key';
import { KEYBOARD_SIZES, visibleRange, type KeyboardChoice, type KeyboardSize } from './theory/keyboardLayout';
import { useWindowWidth } from './useWindowWidth';
import { guessKey } from './theory/keyGuess';
import { noteNameWithOctave, pitchClass } from './theory/notes';
import {
  appendChord,
  MAX_PROGRESSION,
  progressionText,
  isProgressionItem,
  sameHarmony as sameChord,
  type ProgressionItem,
  type SavedProgression,
} from './theory/progression';
import { isStyleId, type StyleId } from './theory/styles';
import { suggestNext, type Suggestion } from './theory/suggest';
import { surprise, voiceProgression } from './theory/surprise';
import { decodeShare, encodeShare, type SharedProgression } from './share';
import { closestVoicing, voiceMoves } from './theory/voicing';
import { usePersistentState } from './usePersistentState';
import { useSettledNotes } from './useSettledNotes';
import { useUndoableState } from './useUndoableState';
import { usePractice, type PracticeMode } from './usePractice';
import { useTouch } from './useTouch';
import { PracticeView } from './components/PracticeView';

const isSize = (v: unknown): v is KeyboardChoice => v === 'auto' || KEYBOARD_SIZES.includes(v as KeyboardSize);
const isShift = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= 7;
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

type View = 'explore' | 'progression' | 'practice';
const isView = (v: unknown): v is View => v === 'explore' || v === 'progression' || v === 'practice';
const isPracticeMode = (v: unknown): v is PracticeMode => v === 'own-pace' || v === 'in-time';
const isPracticeBpm = (v: unknown): v is number => typeof v === 'number' && v >= 40 && v <= 200;
const isItems = (v: unknown): v is ProgressionItem[] => Array.isArray(v) && v.every(isProgressionItem);
const isSaved = (v: unknown): v is SavedProgression[] =>
  Array.isArray(v) && v.every((s) => typeof s?.name === 'string' && isItems(s?.items));
const isBpm = (v: unknown): v is number => typeof v === 'number' && v >= 40 && v <= 220;

export function App() {
  const [size, setSize] = usePersistentState<KeyboardChoice>('chordfinder.size', 'auto', isSize);
  const [octaveShift, setOctaveShift] = usePersistentState('chordfinder.octave', 0, isShift);
  const width = useWindowWidth();
  const [useSustain, setUseSustain] = usePersistentState('chordfinder.sustain', true, isBool);
  const [pickedKey, setPickedKey] = usePersistentState<MusicalKey | null>('chordfinder.key', null, isKeyOrNull);
  const [held, setHeld] = useState(EMPTY_HELD);
  const [clicked, setClicked] = useState<ReadonlySet<number>>(new Set());
  const [history, setHistory] = useState<ChordId[]>([]);
  const [lastChordNotes, setLastChordNotes] = useState<readonly number[]>([]);
  const [hovered, setHovered] = useState<Preview | null>(null);
  const [pinned, setPinned] = useState<Preview | null>(null);
  const [view, setView] = usePersistentState<View>('chordfinder.view', 'explore', isView);
  const progression = useUndoableState<ProgressionItem[]>('chordfinder.progression', [], isItems);
  const items = progression.value;
  const setItems = progression.set;
  const [saved, setSaved] = usePersistentState<SavedProgression[]>('chordfinder.saved', [], isSaved);
  const [recording, setRecording] = usePersistentState('chordfinder.recording', true, isBool);
  const [bpm, setBpm] = usePersistentState('chordfinder.bpm', 90, isBpm);
  const [loop, setLoop] = usePersistentState('chordfinder.loop', true, isBool);
  const [style, setStyle] = usePersistentState<StyleId>('chordfinder.style', 'pop', isStyleId);
  const [simple, setSimple] = usePersistentState('chordfinder.beginner', true, isBool);
  const sound = useSynth();
  const touch = useTouch();
  const player = usePlayer(items, bpm, loop);

  // ---- MIDI in ----
  // Held notes live in a ref too, so the synth can react within the MIDI event
  // instead of waiting for React to render.
  const heldRef = useRef<HeldNotesState>(EMPTY_HELD);
  const sustainRef = useRef(useSustain);
  sustainRef.current = useSustain;
  const soundRef = useRef(sound.soundOn);
  soundRef.current = sound.soundOn;

  const updateHeld = useCallback((next: HeldNotesState, noteOn?: [number, number]) => {
    const prev = heldRef.current;
    if (next === prev) return;
    heldRef.current = next;
    setHeld(next);
    if (!soundRef.current) return;
    if (noteOn) synth.noteOn(noteOn[0], noteOn[1]);
    const now = new Set(soundingNotes(next));
    for (const n of soundingNotes(prev)) if (!now.has(n)) synth.noteOff(n);
  }, []);

  // ---- record button on the keyboard (MIDI learn) ----
  const [recordButton, setRecordButton] = usePersistentState<ButtonBinding | null>(
    'chordfinder.recordButton',
    null,
    isBinding,
  );
  const [learning, setLearning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (text: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };
  const lastButtonPress = useRef(0);
  const buttonRef = useRef({ learning, recordButton });
  buttonRef.current = { learning, recordButton };
  const toggleRecording = useCallback(() => {
    setRecording((r) => {
      showToast(r ? 'Recording paused' : 'Recording');
      return !r;
    });
  }, []); // setters are stable

  const onMessage = useCallback(
    (data: Uint8Array) => {
      const { learning: isLearning, recordButton: binding } = buttonRef.current;
      if (isLearning) {
        const learned = learnFrom(data);
        if (learned) {
          setRecordButton(learned);
          setLearning(false);
          showToast('Record button learned');
          return;
        }
      } else if (binding) {
        const hit = matchButton(binding, data);
        // Momentary buttons send press then release; latching ones send "on" for one
        // press and "off" for the next. A release with no recent press is a press too.
        const now = performance.now();
        if (hit === 'press' || (hit === 'release' && now - lastButtonPress.current > 1000)) {
          if (hit === 'press') lastButtonPress.current = now;
          toggleRecording();
        }
        if (hit) return;
      }
      const next = applyMidiMessage(heldRef.current, data, { useSustain: sustainRef.current });
      const isNoteOn = ((data[0] ?? 0) & 0xf0) === 0x90 && (data[2] ?? 0) > 0;
      updateHeld(next, isNoteOn ? [data[1]!, data[2]!] : undefined);
    },
    [updateHeld, toggleRecording],
  );
  const midi = useMidi(onMessage);

  const onSustain = (on: boolean) => {
    setUseSustain(on);
    if (!on) updateHeld(setPedal(heldRef.current, false));
  };

  const toggleClicked = (note: number) => {
    if (!clicked.has(note) && sound.soundOn) {
      synth.unlock();
      synth.pluck(note);
    }
    setClicked((prev) => {
      const next = new Set(prev);
      if (next.has(note)) next.delete(note);
      else next.add(note);
      return next;
    });
  };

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
    if (recording && view !== 'practice')
      setItems((prev) =>
        appendChord(prev, { id: { rootPc: id.rootPc, type: id.type, bassPc: id.bassPc ?? null }, notes: [...settled] }),
      );
    // Record once per settled chord, not when the key (and so the spelling) changes.
  }, [settled]);

  const live = settled.length > 0;
  const shown = live ? liveDetection : detectChord(lastChordNotes, key);
  const current = shown.kind === 'chord' ? shown : null;

  // ---- notes the app is playing (progression playback, or a chord you clicked to hear) ----
  const [flash, setFlash] = useState<readonly number[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashNotes = (notes: readonly number[], ms = 1200) => {
    if (flashTimer.current) clearTimeout(flashTimer.current);
    setFlash(notes);
    flashTimer.current = setTimeout(() => setFlash([]), ms);
  };
  const playingItem = player.step !== null ? items[player.step] : undefined;
  const appNotes = playingItem?.notes ?? flash;

  // Colour keys by chord-tone role: yours as soon as they're pressed, then the app's.
  const keyColours = useMemo(() => {
    const map = new Map<number, string>();
    const colour = (notes: readonly number[]) => {
      const d = detectChord(notes, key);
      if (d.kind !== 'chord') return;
      for (const n of notes) {
        const tone = d.tones.find((t) => t.pc === pitchClass(n));
        if (tone) map.set(n, ROLE_COLOURS[tone.role]);
      }
    };
    colour(appNotes);
    colour(sounding);
    return map;
  }, [sounding, appNotes, key]);

  // ---- practice ----
  const [practiceMode, setPracticeMode] = usePersistentState<PracticeMode>(
    'chordfinder.practiceMode',
    'own-pace',
    isPracticeMode,
  );
  const [practiceBpm, setPracticeBpm] = usePersistentState('chordfinder.practiceBpm', 60, isPracticeBpm);
  const [practiceClicks, setPracticeClicks] = usePersistentState('chordfinder.practiceClicks', true, isBool);
  const practice = usePractice({
    items,
    sounding,
    settled,
    active: view === 'practice',
    mode: practiceMode,
    bpm: practiceBpm,
    setBpm: setPracticeBpm,
    clicks: practiceClicks && sound.soundOn,
    onHit: () => setClicked(new Set()),
  });
  const practiceGhost = useMemo(() => new Set(practice.targetNotes), [practice.targetNotes]);
  // Right notes green, wrong notes red.
  const practiceColours = useMemo(() => {
    const map = new Map<number, string>();
    for (const n of practice.live?.correct ?? []) map.set(n, 'var(--third)');
    for (const n of practice.live?.wrong ?? []) map.set(n, 'var(--wrong)');
    return map;
  }, [practice.live]);

  // ---- suggestions ----
  // Beginner mode swaps theory reasons for plain English.
  const plainify = (list: Suggestion[], from: ChordId) =>
    simple ? list.map((s) => ({ ...s, reason: plainReason(key, from, s) })) : list;
  const currentId = current ? `${current.id.rootPc}:${current.id.type}` : '';
  const suggestions = useMemo(
    () => (current ? plainify(suggestNext(current.id, key, style), current.id) : []),
    [currentId, key, style, simple], // current is rebuilt each render; its identity is root + type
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

  const audition = (notes: readonly number[]) => {
    if (!sound.soundOn) return;
    synth.unlock();
    synth.stopScheduled();
    synth.playChord(notes);
  };
  // Ctrl/Cmd+Z undoes progression edits; Ctrl+Shift+Z or Ctrl+Y redoes.
  const { undo, redo } = progression;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA'))
        return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) undo();
      else if ((k === 'z' && e.shiftKey) || k === 'y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const pickSuggestion = (s: Suggestion) => {
    const unpin = pinned && sameChord(pinned.id, s.id) && pinned.id.type === s.id.type;
    setPinned(unpin ? null : { id: s.id, reason: s.reason });
    if (!unpin) audition(closestVoicing(voicingBasis, chordPitchClasses(s.id)));
  };
  const pickWheel = (id: ChordId) => {
    const fromList = suggestions.find((s) => sameChord(s.id, id));
    const target = fromList?.id ?? id;
    setPinned(fromList ? { id: fromList.id, reason: fromList.reason } : { id });
    audition(closestVoicing(voicingBasis, chordPitchClasses(target)));
  };

  // ---- progression ----
  const lastItem = items.at(-1);
  const lastItemId = lastItem ? `${lastItem.id.rootPc}:${lastItem.id.type}` : '';
  const nextUp = useMemo(
    () => (lastItem ? plainify(suggestNext(lastItem.id, key, style), lastItem.id) : []),
    [lastItemId, key, style, simple], // identity of the last chord is root + type
  );
  // "Surprise me": add a good-sounding four-chord phrase and play it.
  const [surpriseNote, setSurpriseNote] = useState<string | null>(null);
  const lastSurprise = useRef<string | undefined>(undefined);
  // ---- share links ----
  const shareLink = async (): Promise<'shared' | 'copied' | 'failed'> => {
    const hash = encodeShare({ chords: items.map((i) => i.id), key: pickedKey ?? key, style, bpm });
    const url = `${location.origin}${location.pathname}#${hash}`;
    const text = progressionText(items, key);
    try {
      if (touch && navigator.share) {
        await navigator.share({ title: 'ChordFinder progression', text, url });
        return 'shared';
      }
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  };

  // Opening a shared link: load it straight away if there's nothing to lose, else ask.
  const [incoming, setIncoming] = useState<SharedProgression | null>(null);
  const openShared = (shared: SharedProgression) => {
    player.stop();
    setItems(voiceProgression(shared.chords));
    if (shared.key) setPickedKey(shared.key);
    if (shared.style) setStyle(shared.style);
    if (shared.bpm) setBpm(shared.bpm);
    setView('progression');
    setIncoming(null);
  };
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    const check = () => {
      const shared = decodeShare(location.hash);
      if (!shared) return;
      window.history.replaceState(null, '', location.pathname + location.search);
      if (itemsRef.current.length === 0) openShared(shared);
      else setIncoming(shared);
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, []); // run once; reads the latest items through a ref

  const surpriseMe = () => {
    const s = surprise(key, style, items.at(-1), Math.random, lastSurprise.current);
    lastSurprise.current = s.name;
    const next = [...items, ...s.items].slice(-MAX_PROGRESSION);
    setItems(next);
    setSurpriseNote(`${s.name}: ${s.items.map((i) => formatChord(i.id, key).text).join(' ')}`);
    if (sound.soundOn) player.play(next.length - s.items.length, next);
  };

  const tryNext = (s: Suggestion) => {
    const notes = closestVoicing(lastItem?.notes ?? [], chordPitchClasses(s.id));
    setItems((prev) => appendChord(prev, { id: s.id, notes }));
    audition(notes);
    flashNotes(notes);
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
      ? [
          `${current.name.text} to ${previewName!.text}`,
          STEP_WORDS[fifthsDistance(current.id.rootPc, preview.id.rootPc)]!,
        ]
      : ['Key of', keyLabel(key)];

  const top = suggestions[0];
  const beginnerTip = preview
    ? `The dashed keys show where your fingers go. Play them to hear ${previewName?.text ?? 'it'}.`
    : top
      ? `Not sure? Try ${top.text}. ${touch ? 'Tap' : 'Hover over'} it to see which keys to press, then play it.`
      : 'Tip: press three or more keys at once to make a chord. Try C, E and G together.';

  const lit = useMemo(() => new Set([...sounding, ...appNotes]), [sounding, appNotes]);
  const range = visibleRange(size, width, octaveShift);
  const { low, high } = range;
  const outOfRange = [...lit].filter((n) => n < low || n > high);
  const spellMidi = (n: number) => prettyAccidentals(spellPitchClass(n, key));
  const selectedText = pinned ? formatChord(pinned.id, key).text : null;

  return (
    <div className="app">
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {incoming && (
        <div className="share-banner" role="dialog" aria-label="Shared progression">
          <span>
            Someone shared a progression with you:{' '}
            <b>{incoming.chords.map((c) => formatChord(c, incoming.key ?? key).text).join(' ')}</b>
          </span>
          <button type="button" className="pill surprise" onClick={() => openShared(incoming)}>
            Open it
          </button>
          <button type="button" className="pill" onClick={() => setIncoming(null)}>
            No thanks
          </button>
          <span className="muted-inline small">Opening replaces your current progression (Undo brings it back).</span>
        </div>
      )}
      <StatusBar
        midi={midi}
        size={size}
        onSize={setSize}
        useSustain={useSustain}
        onSustain={onSustain}
        recordButton={{
          binding: recordButton,
          learning,
          setLearning,
          forget: () => setRecordButton(null),
        }}
        nav={
          <nav className="tabs" aria-label="View">
            <button type="button" className={view === 'explore' ? 'active' : ''} onClick={() => setView('explore')}>
              Explore
            </button>
            <button
              type="button"
              className={view === 'progression' ? 'active' : ''}
              onClick={() => setView('progression')}
            >
              Progression{items.length > 0 && <span className="count">{items.length}</span>}
              {recording && <i className="rec-dot small" aria-label="recording" />}
            </button>
            <button type="button" className={view === 'practice' ? 'active' : ''} onClick={() => setView('practice')}>
              Practice
            </button>
          </nav>
        }
      >
        <label className="pill toggle" title="Explain chords in plain English instead of music theory">
          <input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} />
          Beginner mode
        </label>
        <SoundControl sound={sound} />
        <KeyPicker current={key} picked={pickedKey} source={guess ? 'detected' : 'default'} onPick={setPickedKey} />
      </StatusBar>

      {view === 'practice' ? (
        <PracticeView
          items={items}
          musicalKey={key}
          practice={practice}
          mode={practiceMode}
          setMode={setPracticeMode}
          bpm={practiceBpm}
          setBpm={setPracticeBpm}
          clicks={practiceClicks}
          setClicks={setPracticeClicks}
          onHear={audition}
          onSurprise={surpriseMe}
          onGoToProgression={() => setView('progression')}
          touch={touch}
        />
      ) : view === 'progression' ? (
        <ProgressionView
          items={items}
          setItems={setItems}
          musicalKey={key}
          recording={recording}
          setRecording={setRecording}
          bpm={bpm}
          setBpm={setBpm}
          loop={loop}
          setLoop={setLoop}
          player={player}
          nextUp={nextUp}
          onSurprise={surpriseMe}
          onShare={shareLink}
          surpriseNote={surpriseNote}
          simple={simple}
          onTry={tryNext}
          undo={progression}
          stylePicker={<StylePicker value={style} onChange={setStyle} />}
          onAudition={(item) => {
            audition(item.notes);
            flashNotes(item.notes);
          }}
          saved={saved}
          setSaved={setSaved}
        />
      ) : (
        <main className="stage">
          <div className="wheel-col">
            <Wheel musicalKey={key} states={wheelStates} centre={centre} size={400} onPick={pickWheel} />
          </div>
          <div className="info">
            {preview && previewName ? (
              <PreviewHeader
                from={current?.name ?? null}
                to={previewName}
                reason={preview.reason ?? (simple ? plainDescription(key, preview.id) : describeInKey(key, preview.id))}
                moves={voicingBasis.length > 0 ? describeMoves(voiceMoves(voicingBasis, previewNotes), key) : []}
              />
            ) : (
              <ChordHeader detection={shown} musicalKey={key} live={live} simple={simple} />
            )}
            <StylePicker value={style} onChange={setStyle} />
            <div className="next-label">
              Where to go next
              {current && !simple && (
                <span className="roman-current">
                  {romanNumeral(key, current.id)} in {keyLabel(key)}
                </span>
              )}
            </div>
            <SuggestionList
              suggestions={suggestions}
              simple={simple}
              musicalKey={key}
              selected={selectedText}
              onHover={(s) => setHovered(s ? { id: s.id, reason: s.reason } : null)}
              onSelect={pickSuggestion}
            />
            {simple && <p className="tip">{beginnerTip}</p>}
          </div>
        </main>
      )}

      <div className="kb-dock">
        <div className="kb-legend">
          {view === 'explore' && preview && previewName ? (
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
                Play {previewName.text} {recording ? 'to add it to your progression' : 'to move on'}
                {pinned ? ' · Esc to close' : ''}
              </span>
            </>
          ) : (
            <>
              {playingItem && (
                <span className="now-playing">
                  <svg width="10" height="12" aria-hidden="true">
                    <path d="M1 1L9 6L1 11Z" fill="currentColor" />
                  </svg>
                  Playing <b>{formatChord(playingItem.id, key).text}</b>
                  <span className="muted-inline">
                    {' '}
                    {player.step! + 1} of {items.length} · {appNotes.map(spellMidi).join(' ')}
                  </span>
                </span>
              )}
              {outOfRange.length > 0 && (
                <span className="warn">
                  {outOfRange.map(noteNameWithOctave).join(', ')} {outOfRange.length === 1 ? 'is' : 'are'} off screen.
                  Use the ◀ ▶ arrows to move the keyboard.
                </span>
              )}
              {clicked.size > 0 && (
                <button type="button" className="pill button right" onClick={() => setClicked(new Set())}>
                  Clear clicked notes
                </button>
              )}
            </>
          )}
          {range.size < 88 && (
            <span className="octave-shift">
              <button
                type="button"
                className="pill icon"
                onClick={() => setOctaveShift(octaveShift - 1)}
                disabled={!range.canShiftDown}
                aria-label="Show lower keys"
              >
                ◀
              </button>
              <span className="muted-inline">
                {noteNameWithOctave(low)}–{noteNameWithOctave(high)}
              </span>
              <button
                type="button"
                className="pill icon"
                onClick={() => setOctaveShift(octaveShift + 1)}
                disabled={!range.canShiftUp}
                aria-label="Show higher keys"
              >
                ▶
              </button>
            </span>
          )}
        </div>

        <Keyboard
          low={low}
          high={high}
          lit={lit}
          colours={view === 'practice' ? practiceColours : keyColours}
          ghost={view === 'practice' ? practiceGhost : ghost}
          label={spellMidi}
          onToggle={toggleClicked}
        />
      </div>
    </div>
  );
}
