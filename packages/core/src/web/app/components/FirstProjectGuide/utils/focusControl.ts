/** the left toolbar's Camera Preview button (DrawingToolButtonGroup) */
export const PREVIEW_BUTTON_ID = 'left-Preview';
/** the top bar's Go button (TopBar/GoButton) */
export const GO_BUTTON_ID = 'topbar-go';

export const HIGHLIGHT_CLASS = 'first-project-guide-highlight';

const HIGHLIGHT_MS = 4000;

/**
 * Moves focus to an ordinary editor control without pressing it, and rings it for a moment so a
 * pointer user sees where it is (programmatic focus after a click shows no focus ring). The control
 * keeps its own behavior; the user still chooses to press it. Returns whether the control took focus.
 */
export const focusEditorControl = (id: string): boolean => {
  const control = document.getElementById(id);

  if (!(control instanceof HTMLElement)) return false;

  control.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  control.focus();

  if (document.activeElement !== control) return false;

  control.classList.add(HIGHLIGHT_CLASS);

  const removeHighlight = () => {
    clearTimeout(timer);
    control.classList.remove(HIGHLIGHT_CLASS);
    control.removeEventListener('blur', removeHighlight);
  };
  const timer = setTimeout(removeHighlight, HIGHLIGHT_MS);

  control.addEventListener('blur', removeHighlight);

  return true;
};

/**
 * Whether an ordinary editor control can take a hand-off now: it exists and is neither disabled
 * (natively or by `aria-disabled`) nor busy (`aria-busy`, e.g. Go while a job is being prepared)
 */
export const isControlAvailable = (id: string): boolean => {
  const control = document.getElementById(id);

  if (!(control instanceof HTMLElement)) return false;

  if ((control as HTMLButtonElement).disabled) return false;

  return control.getAttribute('aria-disabled') !== 'true' && control.getAttribute('aria-busy') !== 'true';
};

/**
 * Hands focus to an available editor control without pressing it (`focusEditorControl`). A missing,
 * disabled or busy control, or one that did not take focus, is an unsuccessful hand-off.
 */
export const handOffTo = (id: string): boolean => isControlAvailable(id) && focusEditorControl(id);
