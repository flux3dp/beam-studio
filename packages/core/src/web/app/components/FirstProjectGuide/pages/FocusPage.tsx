import React from 'react';

import { Checkbox } from 'antd';

import useI18n from '@core/helpers/useI18n';

import styles from '../FirstProjectGuide.module.scss';
import FocusDemo from '../FocusDemo';
import { FOCUS_CHECK_ID } from '../ids';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * 3 · Focus on the material: why focusing matters, then the machine's own focus demonstration
 * (`FocusDemo`: the original film, numbered directions, stills and the focus article). The physical
 * edition passes its pack's reviewed directions and asks the operator to confirm focusing, which
 * starts a new placement session. Never the toolbar's autofocus; playing the film is never needed.
 */
const FocusPage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { copy, isPhysical, pack } = useGuideExample();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const isFocused = useFirstProjectGuideStore((state) => state.isFocused);
  const setFocused = useFirstProjectGuideStore((state) => state.setFocused);

  return (
    <>
      <p>{t.focus_why}</p>
      {/* reading: the machine's exact model (an unknown one gets the generic direction, no film), or the
          labelled beamo II example without a machine */}
      <FocusDemo
        model={isPhysical ? pack.model : machine?.model}
        steps={isPhysical ? copy.focusSteps : undefined}
        variant="page"
      />
      {isPhysical && (
        <Checkbox checked={isFocused} className={styles.check} onChange={(event) => setFocused(event.target.checked)}>
          <span id={FOCUS_CHECK_ID}>{t.focus_checked}</span>
        </Checkbox>
      )}
    </>
  );
};

export default FocusPage;
