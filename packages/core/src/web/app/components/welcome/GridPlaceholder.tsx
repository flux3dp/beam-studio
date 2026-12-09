import React from 'react';

import styles from './GridFile.module.scss';

interface Props {
  /** What to do about the empty state, e.g. sign in */
  action?: { label: string; onClick: () => void };
  hint?: string;
  placeholder: string;
}

const GridPlaceholder = ({ action, hint, placeholder }: Props) => {
  return (
    <div className={styles['text-container']}>
      <div className={styles['text-content']}>
        <div className={styles.text}>{placeholder}</div>
        {hint && <div className={styles.hint}>{hint}</div>}
        {action && (
          <button className={styles.action} onClick={action.onClick} type="button">
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
};

export default GridPlaceholder;
