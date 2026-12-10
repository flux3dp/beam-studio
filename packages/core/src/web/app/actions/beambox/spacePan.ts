import { isFocusingOnInputs } from '@core/helpers/shortcuts';

/** Dialogs drawn over the editor: antd modals and drawers, alerts, native <dialog> and the setup dialog. */
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog';

/**
 * Whether a Space keydown should start panning the canvas. Space is left alone in text fields and
 * inside dialogs over the editor: there it presses the focused button or toggles a checkbox or
 * switch, which a prevented keydown would cancel.
 */
export const shouldStartSpacePan = (evt: KeyboardEvent): boolean => {
  if (evt.key !== ' ' || isFocusingOnInputs()) return false;

  const { target } = evt;

  return !(target instanceof Element && target.closest(DIALOG_SELECTOR));
};
