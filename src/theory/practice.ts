/**
 * Play-along practice: judge what you're holding against the target chord,
 * and keep score across a round.
 */
import { chordIntervals, chordPitchClasses, type ChordId } from './chordName';
import { pitchClass } from './notes';

export type JudgeStatus = 'empty' | 'partial' | 'match' | 'wrong';

export interface Judgement {
  status: JudgeStatus;
  /** Held notes that belong to the chord. */
  correct: number[];
  /** Held notes that don't. */
  wrong: number[];
  /** Pitch classes of the chord still to add. */
  missing: number[];
}

/**
 * Compare held notes with a target chord. Any octave or inversion counts.
 * A chord of four or more notes may leave out its perfect fifth, as pianists do.
 */
export function judge(held: readonly number[], target: ChordId): Judgement {
  const pcs = chordPitchClasses(target);
  const fifthPc = chordIntervals(target.type).includes('5P') ? pitchClass(target.rootPc + 7) : null;
  const correct = held.filter((n) => pcs.includes(pitchClass(n)));
  const wrong = held.filter((n) => !pcs.includes(pitchClass(n)));
  const heldPcs = new Set(held.map(pitchClass));
  const missing = pcs.filter((pc) => !heldPcs.has(pc));
  const optional = pcs.length >= 4 && fifthPc !== null ? [fifthPc] : [];
  const required = missing.filter((pc) => !optional.includes(pc));

  let status: JudgeStatus;
  if (held.length === 0) status = 'empty';
  else if (wrong.length > 0) status = 'wrong';
  else if (required.length === 0) status = 'match';
  else status = 'partial';
  return { status, correct, wrong, missing: required };
}

export interface ChordResult {
  /** Wrong attempts before getting it. */
  misses: number;
  /** Seconds taken. */
  seconds: number;
  /** Ran out of time (in-time mode). */
  timedOut: boolean;
}

export interface PracticeState {
  index: number;
  results: ChordResult[];
  /** Wrong attempts on the current chord. */
  misses: number;
  /** When the current chord started (ms). */
  startedAt: number;
  done: boolean;
}

export type PracticeAction =
  | { type: 'restart'; now: number }
  | { type: 'wrong' }
  | { type: 'hit'; now: number; total: number }
  | { type: 'timeout'; now: number; total: number };

export function startPractice(now: number): PracticeState {
  return { index: 0, results: [], misses: 0, startedAt: now, done: false };
}

function finishChord(s: PracticeState, now: number, total: number, timedOut: boolean): PracticeState {
  const results = [...s.results, { misses: s.misses, seconds: (now - s.startedAt) / 1000, timedOut }];
  const index = s.index + 1;
  return { index, results, misses: 0, startedAt: now, done: index >= total };
}

export function practiceReducer(s: PracticeState, a: PracticeAction): PracticeState {
  switch (a.type) {
    case 'restart':
      return startPractice(a.now);
    case 'wrong':
      return s.done ? s : { ...s, misses: s.misses + 1 };
    case 'hit':
      return s.done ? s : finishChord(s, a.now, a.total, false);
    case 'timeout':
      return s.done ? s : finishChord(s, a.now, a.total, true);
  }
}

export interface RoundSummary {
  total: number;
  /** Chords played with no wrong notes and in time. */
  clean: number;
  /** 0–100. */
  accuracy: number;
  averageSeconds: number;
  perfect: boolean;
}

export function summarise(results: readonly ChordResult[]): RoundSummary {
  const total = results.length;
  const clean = results.filter((r) => r.misses === 0 && !r.timedOut).length;
  const averageSeconds = total ? results.reduce((s, r) => s + r.seconds, 0) / total : 0;
  return {
    total,
    clean,
    accuracy: total ? Math.round((clean / total) * 100) : 0,
    averageSeconds,
    perfect: total > 0 && clean === total,
  };
}

/** Tempo for the next in-time round: a perfect round speeds up by 5 BPM. */
export function nextTempo(bpm: number, summary: RoundSummary): number {
  return summary.perfect ? Math.min(200, bpm + 5) : bpm;
}
