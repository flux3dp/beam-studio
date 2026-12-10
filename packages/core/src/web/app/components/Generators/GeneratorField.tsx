import type { ReactNode } from 'react';
import React from 'react';

import styles from './GeneratorField.module.scss';

export interface FieldControlProps {
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  /** set for a group (radio buttons), which a <label> cannot name */
  'aria-labelledby'?: string;
  id: string;
}

export interface GeneratorFieldProps {
  /** Renders the control with its id and the links to the hint and the error */
  children: (control: FieldControlProps) => ReactNode;
  error?: ReactNode;
  /** Extra controls after the message, e.g. Retry for a font that did not load */
  extra?: ReactNode;
  /** The control is a group of inputs (radio buttons) named by the label's id */
  group?: boolean;
  hint?: ReactNode;
  id: string;
  label: ReactNode;
}

/** A labelled control with an optional hint and its inline error, linked for screen readers */
const GeneratorField = ({
  children,
  error,
  extra,
  group = false,
  hint,
  id,
  label,
}: GeneratorFieldProps): React.JSX.Element => {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const labelId = `${id}-label`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      {group ? (
        <div className={styles.label} id={labelId}>
          {label}
        </div>
      ) : (
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
      )}
      {children({
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-labelledby': group ? labelId : undefined,
        id,
      })}
      {hint && (
        <div className={styles.hint} id={hintId}>
          {hint}
        </div>
      )}
      {error && (
        <div className={styles.error} id={errorId}>
          {error}
        </div>
      )}
      {extra}
    </div>
  );
};

export default GeneratorField;
