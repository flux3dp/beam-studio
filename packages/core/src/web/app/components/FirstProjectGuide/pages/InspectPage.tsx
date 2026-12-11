import React from 'react';

import { Button } from 'antd';

import { showFlux101 } from '@core/app/components/dialogs/Flux101';
import useI18n from '@core/helpers/useI18n';

import { ExampleFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * 7 · Check your piece: compare the wood with the picture. An approved pack may show the photo of its
 * finished specimen. "The result looks different" shows what to check and a new try. Reading ends
 * here, with the course as a separate choice.
 */
const InspectPage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { copy, isPhysical, pack } = useGuideExample();
  const close = useFirstProjectGuideStore((state) => state.close);
  const isDifferent = useFirstProjectGuideStore((state) => state.isDifferent);
  const newAttempt = useFirstProjectGuideStore((state) => state.newAttempt);
  const reference = pack.resultPhoto ? (
    <ExampleFigure caption={t.result_caption} photo={pack.resultPhoto} />
  ) : (
    <ExampleFigure caption={copy.name} />
  );

  if (isPhysical) {
    return (
      <>
        {reference}
        <p>{copy.inspect ?? t.inspect_other}</p>
        {isDifferent && (
          <div className={styles.recovery} role="status">
            <p>{t.recovery_piece}</p>
            <Button onClick={newAttempt}>{t.review_again}</Button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      {reference}
      <p>{t.inspect_other}</p>
      <p>{t.recovery_piece}</p>
      <p className={styles.finish}>{t.reading_finish}</p>
      {/* the course is a separate, optional choice */}
      <Button
        className={styles.link}
        onClick={() => {
          close();
          showFlux101();
        }}
        type="link"
      >
        {t.open_flux_101}
      </Button>
    </>
  );
};

export default InspectPage;
