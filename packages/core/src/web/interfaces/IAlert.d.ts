import type { ReactNode } from 'react';

import type { IButton } from './IButton';
import type { IDeviceInfo } from './IDevice';

export type MessageIcon = 'error' | 'info' | 'notice' | 'success' | 'warning';

export type AlertButton = IButton & {
  /** Focus this button when the alert opens. */
  autoFocus?: boolean;
  /**
   * The button Esc presses. Set for the generated No / Cancel and for the lone default OK; custom
   * buttons leave it unset, so Esc never runs an action such as "Abort" on the user's behalf.
   */
  isDismiss?: boolean;
  isLeft?: boolean;
};

export interface IAlert {
  alwaysTriggerCheckboxCallbacks?: boolean;
  animationSrcs?: Array<{ src: string; type: string }>;
  buttonLabels?: string[];
  buttons?: AlertButton[];
  buttonType?: string;
  callbacks?: Function | Function[];
  cameraProgress?: { captured?: number; total?: number };
  caption?: string;
  checkbox?: {
    /** Place consent after any interactive troubleshooting steps. */
    afterChildren?: boolean;
    callbacks: Function | Function[];
    text: string;
  };
  children?: ReactNode;
  /** Group the icon and caption and let footer actions share a row whenever they fit. */
  compact?: boolean;
  device?: IDeviceInfo;
  /**
   * Opt-in footer layout. 'stack-below-600': left and right groups on one row with labels that
   * may wrap; below 600 px wide every button is stacked full width in DOM order. The message also
   * describes the dialog (aria-describedby) and a long caption wraps anywhere.
   */
  footerLayout?: 'stack-below-600';
  iconUrl?: string;
  id?: string;
  isProgress?: false;
  key?: number;
  /**
   * False for a question that has to be answered with one of its buttons, such as a consent
   * prompt: Esc then does nothing. Default true.
   */
  keyboard?: boolean;
  links?: Array<{
    text: string;
    url: string;
  }>;
  /** Only pass the status reported for this incident, never a later polling result. */
  machineStatus?: number;
  message: ReactNode;
  messageIcon?: MessageIcon;
  onCancel?: Function;
  /**
   * Takes over Esc: called instead of the dismiss button (see `AlertButton.isDismiss`), whose
   * callbacks do not fire in that case. Without it, Esc on an alert that has no dismiss button
   * closes the alert and runs nothing.
   */
  onClose?: () => void;
  onConfirm?: Function;
  onNo?: Function;
  onRetry?: Function;
  onYes?: Function;
  primaryButtonIndex?: number;
  receiptKind?: 'start_rejected' | 'start_unknown' | 'upload_unconfirmed';
  reverse?: boolean;
  /** Optional machine detail displayed as literal text, outside the HTML message. */
  technicalDetail?: string;
  type?: string;
  width?: number;
}
