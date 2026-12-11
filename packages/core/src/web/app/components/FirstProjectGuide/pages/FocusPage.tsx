import React from 'react';

import useI18n from '@core/helpers/useI18n';

import FocusDemo from '../FocusDemo';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';

/**
 * 3 · Focus: why focusing matters, then the machine's own focus demonstration (`FocusDemo`: the
 * original film, numbered directions, stills and the focus article). The physical edition passes its
 * pack's reviewed directions; its footer's main button says the wood is focused and moves on, which
 * starts a new placement session. Never the toolbar's autofocus; playing the film is never needed.
 */
const FocusPage = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const { copy, isPhysical, pack } = useGuideExample();
  const machine = useFirstProjectGuideStore((state) => state.machine);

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
    </>
  );
};

export default FocusPage;
