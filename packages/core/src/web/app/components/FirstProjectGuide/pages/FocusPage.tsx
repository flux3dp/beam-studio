import React from 'react';

import useI18n from '@core/helpers/useI18n';

import styles from '../FirstProjectGuide.module.scss';
import FocusSlot from '../FocusSlot';
import HelpLinks from '../HelpLinks';
import useGuideExample from '../useGuideExample';

/**
 * 3 · Focus on the material: why focusing matters, the focus demonstration (FocusSlot), and in the
 * physical edition the pack's three numbered directions. Never the toolbar's autofocus.
 */
const FocusPage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { copy, isPhysical, model } = useGuideExample();

  return (
    <>
      <p>{t.focus_why}</p>
      <FocusSlot model={model} withDirections={isPhysical} />
      {isPhysical && (
        <ol className={styles.directions}>
          {copy.focusSteps.map((direction) => (
            <li key={direction}>{direction}</li>
          ))}
        </ol>
      )}
      <HelpLinks lessonIds={['2-2']} model={model} />
    </>
  );
};

export default FocusPage;
