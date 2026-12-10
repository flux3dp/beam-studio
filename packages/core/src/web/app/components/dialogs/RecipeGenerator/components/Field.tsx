import type { ReactNode } from 'react';
import React from 'react';

import useI18n from '@core/helpers/useI18n';

import type { FieldIssue } from '../types';

import styles from './Field.module.scss';
import { getIssueMessage } from './issueMessage';

export interface FieldControlProps {
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  /** set for a group (radio buttons), which a <label> cannot name */
  'aria-labelledby'?: string;
  id: string;
}

interface FieldProps {
  /** Renders the control with its id and the links to the hint and the error */
  children: (control: FieldControlProps) => ReactNode;
  /** Extra controls after the message, e.g. Retry for a font that did not load */
  extra?: ReactNode;
  /** The control is a group of inputs (radio buttons) named by the label's id */
  group?: boolean;
  hint?: ReactNode;
  id: string;
  issue?: FieldIssue;
  label: ReactNode;
}

/** A labelled control with an optional hint and its inline error, linked for screen readers */
const Field = ({ children, extra, group = false, hint, id, issue, label }: FieldProps): React.JSX.Element => {
  const t = useI18n().recipe_generator;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const labelId = `${id}-label`;
  const describedBy = [hint ? hintId : null, issue ? errorId : null].filter(Boolean).join(' ') || undefined;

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
        'aria-invalid': issue ? true : undefined,
        'aria-labelledby': group ? labelId : undefined,
        id,
      })}
      {hint && (
        <div className={styles.hint} id={hintId}>
          {hint}
        </div>
      )}
      {issue && (
        <div className={styles.error} id={errorId}>
          {getIssueMessage(issue, t)}
        </div>
      )}
      {extra}
    </div>
  );
};

export default Field;
