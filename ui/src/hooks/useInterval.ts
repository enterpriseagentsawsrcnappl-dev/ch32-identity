import { useEffect, useRef } from 'react';

/** Calls `callback` every `ms` milliseconds until unmount. The latest callback is always used. */
export function useInterval(callback: () => void, ms: number): void {
  const saved = useRef(callback);
  saved.current = callback;
  useEffect(() => {
    const id = window.setInterval(() => saved.current(), ms);
    return () => window.clearInterval(id);
  }, [ms]);
}
