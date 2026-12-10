/**
 * Focus return for dialogs that unmount when they close (DialogContext, AlertProgressContext): antd
 * only hands focus back after a close animation, so an unmounted dialog leaves it on the page body.
 */

/**
 * The element a dialog is being opened from, if the user is on the keyboard: it is focused and shows
 * its focus ring (:focus-visible). Null for mouse users, who keep today's behaviour; returning focus to
 * a Start or Frame button they clicked would let Space (pan the canvas) press it again.
 */
export const getKeyboardOpener = (): HTMLElement | null => {
  const element = document.activeElement;

  if (!(element instanceof HTMLElement) || element === document.body) return null;

  try {
    return element.matches(':focus-visible') ? element : null;
  } catch {
    return null;
  }
};

/**
 * Put focus back on the opener, only when the closed dialog left it nowhere (on the body) and the
 * opener is still on the page. Never moves focus another dialog has already taken; never clicks.
 */
export const returnFocus = (opener: HTMLElement): void => {
  const active = document.activeElement;

  if (active && active !== document.body) return;

  if (opener.isConnected) opener.focus();
};
