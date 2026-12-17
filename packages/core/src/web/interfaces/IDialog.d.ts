export type ArrowDirection = 'bottom' | 'left' | 'right' | 'top';
export interface IDialogBoxStyle {
  arrowColor?: string;
  arrowDirection?: ArrowDirection;
  arrowHeight?: number;
  arrowPadding?: number | undefined;
  arrowWidth?: number;
  position: {
    bottom?: number;
    left?: number;
    right?: number;
    top?: number;
  };
}

export interface IPrompt {
  caption?: string;
  defaultValue?: string;
  message?: string;
  onCancel?: () => void;
  /** Return `false` to keep the prompt open */
  onYes?: (value?: string) => boolean | void;
  /** Select the default value once the prompt has opened */
  selectOnOpen?: boolean;
}

export type InputType = 'file' | 'number' | 'password' | 'text';
export type InputValue<T> = T extends 'file'
  ? FileList
  : T extends 'number'
    ? number
    : T extends 'password'
      ? string
      : T extends 'text'
        ? string
        : string;

export interface IInputLightBox<T extends InputType> {
  /** file inputs only: accepted extension(s), e.g. '.bin' */
  accept?: string;
  caption: string;
  confirmText?: string;
  defaultValue?: string;
  /** shown when the chosen file does not match `accept` */
  fileError?: string;
  inputHeader?: string;
  isOpen?: boolean;
  maxLength?: number;
  onCancel?: () => void;
  onClose?: (from?: string) => void;
  onSubmit: (value: InputValue<T>, event?: Event) => Promise<void> | void;
  type: T;
}

export interface DialogFilter {
  extensions: string[];
  name: string;
}
export type OpenDialogProperties =
  | 'createDirectory'
  | 'multiSelections'
  | 'openDirectory'
  | 'openFile'
  | 'promptToCreate';
export interface IDialog {
  getFileFromDialog(options: {
    defaultPath?: string;
    filters?: DialogFilter[];
    properties?: OpenDialogProperties[];
  }): Promise<File>;
  getFilesFromDialog(options: { filters: DialogFilter[] }): Promise<File[]>;
  showOpenDialog(options: {
    defaultPath?: string;
    filters?: DialogFilter[];
    properties?: OpenDialogProperties[];
  }): Promise<{
    canceled: boolean;
    filePaths: string[];
  }>;
  showSaveDialog(title?: string, defaultPath?: string, filters?: DialogFilter[]): Promise<null | string>;
  writeFileDialog(
    getContent: () => Blob | Promise<Blob | string> | string,
    title?: string,
    defaultPath?: string,
    filters?: DialogFilter[],
  ): Promise<null | string>;
}
