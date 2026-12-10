import { useEffect, useState } from 'react';

const QUERY = '(pointer: coarse)';

const getMatches = (): boolean => typeof window !== 'undefined' && Boolean(window.matchMedia?.(QUERY).matches);

/**
 * Whether the primary pointer is coarse (a touch screen), updated when it changes
 */
export const useIsCoarsePointer = (): boolean => {
  const [isCoarse, setIsCoarse] = useState(getMatches);

  useEffect(() => {
    const mql = window.matchMedia?.(QUERY);

    if (!mql) return undefined;

    const update = () => setIsCoarse(mql.matches);

    update();
    mql.addEventListener?.('change', update);

    return () => mql.removeEventListener?.('change', update);
  }, []);

  return isCoarse;
};

export default useIsCoarsePointer;
