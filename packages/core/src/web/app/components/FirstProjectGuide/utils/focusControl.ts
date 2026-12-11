import { useEffect, useState } from 'react';

/** the left toolbar's Camera Preview button (DrawingToolButtonGroup) */
export const PREVIEW_BUTTON_ID = 'left-Preview';
/** the top bar's Go button (TopBar/GoButton) */
export const GO_BUTTON_ID = 'topbar-go';

/**
 * Whether an ordinary editor control can be used now: it exists and is neither disabled (natively or
 * by `aria-disabled`) nor busy (`aria-busy`, e.g. Go while a job is being prepared)
 */
export const isControlAvailable = (id: string): boolean => {
  const control = document.getElementById(id);

  if (!(control instanceof HTMLElement)) return false;

  if ((control as HTMLButtonElement).disabled) return false;

  return control.getAttribute('aria-disabled') !== 'true' && control.getAttribute('aria-busy') !== 'true';
};

/** `isControlAvailable`, kept current while the page shows (the editor re-renders the control freely) */
export const useControlAvailable = (id: string, isWatching = true): boolean => {
  const [isAvailable, setIsAvailable] = useState(() => isControlAvailable(id));

  useEffect(() => {
    if (!isWatching) return undefined;

    const update = () => setIsAvailable(isControlAvailable(id));
    const timer = setInterval(update, 500);

    update();

    return () => clearInterval(timer);
  }, [id, isWatching]);

  return isAvailable;
};
