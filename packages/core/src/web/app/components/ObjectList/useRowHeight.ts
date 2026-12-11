import { useEffect, useState } from 'react';

import { ROW_HEIGHT, TOUCH_ROW_HEIGHT } from './constants';

const QUERY = '(pointer: coarse)';

const isCoarse = (): boolean => typeof window !== 'undefined' && Boolean(window.matchMedia?.(QUERY).matches);

/** One row height per input density: 32 px for a mouse, 44 px where the primary pointer is a finger */
const useRowHeight = (forceTouch = false): number => {
  const [coarse, setCoarse] = useState(isCoarse);

  useEffect(() => {
    const media = window.matchMedia?.(QUERY);

    if (!media?.addEventListener) return undefined;

    const update = () => setCoarse(media.matches);

    media.addEventListener('change', update);

    return () => media.removeEventListener('change', update);
  }, []);

  return forceTouch || coarse ? TOUCH_ROW_HEIGHT : ROW_HEIGHT;
};

export default useRowHeight;
