import React, { useId } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';

import type { DraftMeta } from '@core/helpers/browserCopies/types';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import { formatTimeForCopies, getWorkareaLabel } from './utils/copyLabels';

interface RecoverySuggestionProps {
  className?: string;
  draft: DraftMeta;
  onLater: () => void;
  onRestore: () => void;
}

/** "Recover a draft — Untitled · Today, 2:32 PM · beamo [Restore] [Later]"; Esc is Later */
const RecoverySuggestion = ({ className, draft, onLater, onRestore }: RecoverySuggestionProps): React.JSX.Element => {
  const { browser_copies: t, topbar } = useI18n();
  const titleId = useId();
  const details = [
    draft.name || topbar.untitled,
    formatTimeForCopies(draft.updatedAt),
    getWorkareaLabel(draft.workarea),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      aria-labelledby={titleId}
      className={classNames(styles.region, styles.recovery, className)}
      data-testid="recovery-suggestion"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          onLater();
        }
      }}
    >
      <div className={styles.text}>
        <h3 className={styles.heading} id={titleId}>
          {t.recover_title}
        </h3>
        {/* announced once, politely, when the offer appears */}
        <p className={styles.description} role="status">
          {details}
        </p>
      </div>
      <div className={styles.actions}>
        <Button onClick={onRestore} type="primary">
          {t.restore}
        </Button>
        <Button onClick={onLater}>{t.later}</Button>
      </div>
    </section>
  );
};

export default RecoverySuggestion;
