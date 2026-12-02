import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { synth } from './audio/synth';
import type { ChordId } from './theory/chordName';
import { judge, nextTempo, practiceReducer, startPractice, summarise, type Judgement } from './theory/practice';
import type { ProgressionItem } from './theory/progression';
import { voiceProgression } from './theory/surprise';

export type PracticeMode = 'own-pace' | 'in-time';

interface UsePracticeOptions {
  items: readonly ProgressionItem[];
  /** Notes held right now (for instant colouring). */
  sounding: readonly number[];
  /** Notes after the rolled-chord debounce (for judging). */
  settled: readonly number[];
  active: boolean;
  mode: PracticeMode;
  bpm: number;
  setBpm: (bpm: number) => void;
  clicks: boolean;
  /** Called after each correct chord (e.g. to clear clicked notes). */
  onHit: () => void;
}

const sameSet = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((n) => b.includes(n));

/** Runs a play-along round over the progression. */
export function usePractice({
  items,
  sounding,
  settled,
  active,
  mode,
  bpm,
  setBpm,
  clicks,
  onHit,
}: UsePracticeOptions) {
  const [state, dispatch] = useReducer(practiceReducer, Date.now(), startPractice);
  const [lastHit, setLastHit] = useState(0);
  const lastHitNotes = useRef<readonly number[] | null>(null);
  const total = items.length;

  // Voicings to show: smooth, around middle C, no bass note (easier to play).
  const idsKey = items.map((i) => `${i.id.rootPc}:${i.id.type}`).join(',');
  const voicings = useMemo(
    () => voiceProgression(items.map((i) => i.id)).map((v) => v.notes.slice(1)),
    [idsKey], // only the chords matter, not their voicings
  );
  const target: ChordId | undefined = items[state.index]?.id;

  const restart = () => {
    lastHitNotes.current = null;
    dispatch({ type: 'restart', now: Date.now() });
  };

  // A new progression, or coming back to the tab, starts a fresh round.
  useEffect(() => {
    if (active) restart();
  }, [active, idsKey, mode]);

  // Judge each settled set of notes once.
  useEffect(() => {
    if (!active || state.done || !target) return;
    if (lastHitNotes.current) {
      if (sameSet(settled, lastHitNotes.current)) return; // still holding the last chord
      lastHitNotes.current = null;
    }
    const j = judge(settled, target);
    if (j.status === 'match') {
      lastHitNotes.current = settled;
      dispatch({ type: 'hit', now: Date.now(), total });
      setLastHit(Date.now());
      onHit();
    } else if (j.status === 'wrong') {
      dispatch({ type: 'wrong' });
    }
  }, [settled]); // judge on new notes only

  // In time: one bar per chord, with a metronome click on each beat.
  useEffect(() => {
    if (!active || mode !== 'in-time' || state.done || total === 0) return;
    const beatMs = 60_000 / bpm;
    let beat = 0;
    if (clicks) synth.click(true);
    const metronome = setInterval(() => {
      beat++;
      if (clicks && beat % 4 !== 0) synth.click(false);
    }, beatMs);
    const timeout = setTimeout(() => dispatch({ type: 'timeout', now: Date.now(), total }), beatMs * 4);
    return () => {
      clearInterval(metronome);
      clearTimeout(timeout);
    };
  }, [active, mode, state.index, state.done, bpm, total, clicks]);

  // A perfect in-time round speeds up the next one.
  const summary = useMemo(() => summarise(state.results), [state.results]);
  useEffect(() => {
    if (state.done && mode === 'in-time') setBpm(nextTempo(bpm, summary));
  }, [state.done]);

  const live: Judgement | null = target ? judge(sounding, target) : null;

  return {
    state,
    summary,
    target,
    targetNotes: voicings[state.index] ?? [],
    nextId: items[state.index + 1]?.id,
    live,
    lastHit,
    restart,
  };
}
