import { Note } from '@tonaljs/tonal';
import { describe, expect, it } from 'vitest';
import { judge, nextTempo, practiceReducer, startPractice, summarise } from './practice';

const midi = (s: string) => (s ? s.split(' ').map((n) => Note.midi(n)!) : []);
const ch = (root: string, type: string) => ({ rootPc: Note.chroma(root)!, type });

describe('judge', () => {
  const C = ch('C', 'M');
  it('accepts the chord in any inversion or octave', () => {
    expect(judge(midi('C4 E4 G4'), C).status).toBe('match');
    expect(judge(midi('E3 G3 C4'), C).status).toBe('match');
    expect(judge(midi('C3 G3 E4 C5'), C).status).toBe('match');
  });

  it('reports partial progress and what is missing', () => {
    const j = judge(midi('C4 E4'), C);
    expect(j.status).toBe('partial');
    expect(j.missing).toEqual([7]);
  });

  it('flags wrong notes', () => {
    const j = judge(midi('C4 F4 G4'), C);
    expect(j.status).toBe('wrong');
    expect(j.wrong).toEqual(midi('F4'));
  });

  it('lets four-note chords drop the fifth, but not triads', () => {
    expect(judge(midi('G3 B3 F4'), ch('G', '7')).status).toBe('match');
    expect(judge(midi('C4 E4'), C).status).toBe('partial');
  });

  it('is empty with nothing held', () => {
    expect(judge([], C).status).toBe('empty');
  });
});

describe('practice round', () => {
  it('scores hits, misses and timeouts', () => {
    let s = startPractice(0);
    s = practiceReducer(s, { type: 'hit', now: 2000, total: 3 });
    s = practiceReducer(s, { type: 'wrong' });
    s = practiceReducer(s, { type: 'hit', now: 5000, total: 3 });
    expect(s.done).toBe(false);
    s = practiceReducer(s, { type: 'timeout', now: 8000, total: 3 });
    expect(s.done).toBe(true);
    expect(s.results).toEqual([
      { misses: 0, seconds: 2, timedOut: false },
      { misses: 1, seconds: 3, timedOut: false },
      { misses: 0, seconds: 3, timedOut: true },
    ]);
    const summary = summarise(s.results);
    expect(summary).toMatchObject({ total: 3, clean: 1, accuracy: 33, perfect: false });
    expect(summary.averageSeconds).toBeCloseTo(8 / 3);
  });

  it('ignores input after the round ends, and restarts', () => {
    let s = practiceReducer(startPractice(0), { type: 'hit', now: 1000, total: 1 });
    expect(practiceReducer(s, { type: 'hit', now: 2000, total: 1 })).toBe(s);
    s = practiceReducer(s, { type: 'restart', now: 3000 });
    expect(s).toEqual(startPractice(3000));
  });

  it('speeds up only after a perfect round', () => {
    const perfect = summarise([{ misses: 0, seconds: 1, timedOut: false }]);
    const sloppy = summarise([{ misses: 2, seconds: 1, timedOut: false }]);
    expect(nextTempo(60, perfect)).toBe(65);
    expect(nextTempo(60, sloppy)).toBe(60);
  });
});
