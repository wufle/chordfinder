import { useCallback, useEffect, useState } from 'react';
import { commit, initHistory, redo as redoHistory, undo as undoHistory, type History } from './undo';

/**
 * Like usePersistentState, with undo and redo. Only the current value is
 * saved to localStorage; the history lasts for the session.
 */
export function useUndoableState<T>(key: string, initial: T, isValid: (v: unknown) => v is T) {
  const [history, setHistory] = useState<History<T>>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (isValid(parsed)) return initHistory(parsed);
      }
    } catch {
      /* ignore */
    }
    return initHistory(initial);
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(history.present));
    } catch {
      /* ignore */
    }
  }, [key, history.present]);

  const set = useCallback((update: T | ((prev: T) => T)) => {
    setHistory((h) => commit(h, typeof update === 'function' ? (update as (prev: T) => T)(h.present) : update));
  }, []);
  const undo = useCallback(() => setHistory(undoHistory), []);
  const redo = useCallback(() => setHistory(redoHistory), []);

  return {
    value: history.present,
    set,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
