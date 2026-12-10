import React, { useId } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';

import type { DraftMeta } from '@core/helpers/browserCopies/types';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';
import { formatTimeForCopies, getWorkareaLabel } from './utils/copyLabels';

interface RecoverySuggestionProps {
  className?: string;
  /** What is offered: its name (null for an untitled drawing), when it was kept, its work area if known */
  draft: Pick<DraftMeta, 'name' | 'updatedAt' | 'workarea'>;
  /**
   * Desktop auto-save backups (components/autoSaveRecovery): the second button reads Discard and
   * gives the offer up for good, so Esc does not press it.
   */
  onDiscard?: () => void;
  /** Web drafts: the second button puts the offer off for this visit, and so does Esc */
  onLater?: () => void;
  onRestore: () => void;
}

/** "Recover a draft — Untitled · Today, 2:32 PM · beamo [Restore] [Later]"; Esc is Later */
const RecoverySuggestion = ({
  className,
  draft,
  onDiscard,
  onLater,
  onRestore,
}: RecoverySuggestionProps): React.JSX.Element => {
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
        if (e.key === 'Escape' && onLater) {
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
        {onLater && <Button onClick={onLater}>{t.later}</Button>}
        {onDiscard && <Button onClick={onDiscard}>{t.discard}</Button>}
      </div>
    </section>
  );
};

export default RecoverySuggestion;
