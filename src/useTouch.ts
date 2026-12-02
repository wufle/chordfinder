import { useEffect, useState } from 'react';

const QUERY = '(hover: none) and (pointer: coarse)';

/** True on touch-first devices (phones, tablets), where there is no hover. */
export function useTouch(): boolean {
  const [touch, setTouch] = useState(() => typeof matchMedia === 'function' && matchMedia(QUERY).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(QUERY);
    const update = () => setTouch(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return touch;
}
