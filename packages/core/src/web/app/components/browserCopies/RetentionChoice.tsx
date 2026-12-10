import React, { useId, useState } from 'react';

import { Button } from 'antd';
import classNames from 'classnames';

import { chooseRetention } from '@core/helpers/browserCopies/service';
import useI18n from '@core/helpers/useI18n';

import styles from './BrowserCopies.module.scss';

interface RetentionChoiceProps {
  className?: string;
  /** False when the user already skipped: only the way back in is offered */
  showSkip?: boolean;
  welcome?: boolean;
}

/**
 * The explicit choice about keeping projects on a (possibly shared) browser profile. An inline
 * region, not a dialog: editing and opening keep working while it is shown, and nothing about a
 * project is stored until Keep copies here. Skip remembers the preference only.
 */
const RetentionChoice = ({ className, showSkip = true, welcome = false }: RetentionChoiceProps): React.JSX.Element => {
  const { browser_copies: t } = useI18n();
  const titleId = useId();
  const [isBusy, setIsBusy] = useState(false);

  const choose = async (retention: 'keep' | 'skip') => {
    setIsBusy(true);

    try {
      await chooseRetention(retention);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      className={classNames(styles.region, welcome && styles.welcome, className)}
      data-testid="retention-choice"
    >
      <div className={styles.text}>
        <h3 className={styles.heading} id={titleId}>
          {t.choice_title}
        </h3>
        <p className={styles.description}>{t.choice_description}</p>
      </div>
      <div className={styles.actions}>
        <Button disabled={isBusy} onClick={() => choose('keep')} type={welcome ? 'default' : 'primary'}>
          {t.keep_copies}
        </Button>
        {showSkip && (
          <Button disabled={isBusy} onClick={() => choose('skip')}>
            {t.skip}
          </Button>
        )}
      </div>
    </section>
  );
};

export default RetentionChoice;
