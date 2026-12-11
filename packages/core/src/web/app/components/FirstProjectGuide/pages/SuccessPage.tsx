import React, { useEffect, useRef } from 'react';

import { Button, Spin } from 'antd';
import { sprintf } from 'sprintf-js';
import { match } from 'ts-pattern';

import CheckMedallion from '@core/app/components/dialogs/MachineChecklist/components/CheckMedallion';
import { popConfetti, rainConfetti } from '@core/helpers/confetti';
import useI18n from '@core/helpers/useI18n';

import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * The piece is made: the picture the owner just engraved with the large check landing on it, the
 * warm line large and centred under it, a burst of confetti from the picture, and where it was saved
 * as a quiet line below. With reduced
 * motion there is no confetti and the check is still, the rest is the same. A failed save keeps the
 * celebration and offers Retry; the footer leads back to the checklist, the course comes second.
 */
const SuccessPage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { picture } = useGuideExample();
  const completion = useFirstProjectGuideStore((state) => state.completion);
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const retryCompletion = useFirstProjectGuideStore((state) => state.retryCompletion);
  const trophyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rect = trophyRef.current?.getBoundingClientRect();

    if (rect) popConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2);

    rainConfetti();
  }, []);

  return (
    <div className={styles.celebration}>
      <div className={styles.trophy} ref={trophyRef}>
        {picture && <img alt="" className={styles['trophy-picture']} draggable={false} src={picture} />}
        <span className={styles['trophy-check']}>
          <CheckMedallion land settle />
        </span>
      </div>
      {/* the hero line; the page heading above carries it for screen readers */}
      <p aria-hidden className={styles['trophy-title']}>
        {t.success_title}
      </p>
      {match(completion)
        .with('saving', () => <Spin size="small" />)
        .with('saved', () => (
          <p className={styles.saved} role="status">
            {sprintf(t.marked_done, { machine: machine?.name ?? '' })}
          </p>
        ))
        .with('failed', () => (
          <>
            <p role="alert">{t.save_failed}</p>
            <Button onClick={retryCompletion}>{t.retry}</Button>
          </>
        ))
        .with('idle', () => null)
        .exhaustive()}
    </div>
  );
};

export default SuccessPage;
