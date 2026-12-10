export const ProgressTypes = {
  NONSTOP: 1,
  STEPPING: 2,
} as const;

export type ProgressType = (typeof ProgressTypes)[keyof typeof ProgressTypes];

export interface IProgress {
  step: number;
  total: number;
}

export interface IProgressDialog {
  /**
   * Whether the progress can be canceled by the user.
   * only used when type is 'stepping' or 'nonstop'.
   */
  canCancel?: boolean;
  caption?: string;
  /**
   * Set by progressCaller.hideById when the user chose Hide Progress: the dialog is no longer
   * rendered, but the item stays in the stack until the operation ends (popById), so it still
   * counts for checkIdExist and hasAnyModal.
   */
  hidden?: boolean;
  /** Replaces the generic "Hiding this window lets the operation continue." next to Hide Progress. */
  hideHint?: string;
  id?: string;
  isProgress?: boolean;
  key?: number;
  message?: string;
  onCancel?: () => void;
  /** Called after the user hid the dialog with Hide Progress. */
  onHide?: () => void;
  percentage?: number | string;
  progressKey?: string;
  /** Default true: without onCancel, the first Esc reveals Hide Progress. False: Esc does nothing. */
  revealOnEsc?: boolean;
  showTips?: boolean;
  /**
   * Nonstop dialogs: shown at once in place of the generic "taking longer than usual" line, which then
   * never appears while it is set. Set and cleared through progressCaller.update.
   */
  slowHint?: string;
  /**
   * Offer Hide Progress only after the percentage has not changed for this long (stepping dialogs),
   * instead of 30 s after opening.
   */
  stallRevealMs?: number;
  timeout?: number;
  type?: ProgressType;
}
