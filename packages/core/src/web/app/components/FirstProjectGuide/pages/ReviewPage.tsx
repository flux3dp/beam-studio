import React from 'react';

import { sprintf } from 'sprintf-js';

import useI18n from '@core/helpers/useI18n';

import ControlSpotlight from '../ControlSpotlight';
import { ControlsFigure } from '../Figures';
import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import useGuideExample from '../useGuideExample';
import { GO_BUTTON_ID, isControlAvailable, useControlAvailable } from '../utils/focusControl';

/**
 * 5 · Start the job: Go in the top bar prepares it (ringed as soon as the page shows), Start Job in
 * the Dashboard starts the laser. Both read 「開始工作」 in Traditional Chinese, so the drawing names
 * the place too. One line on what matters before firing; using Go moves the guide on by itself.
 */
const ReviewPage = (): React.ReactNode => {
  const lang = useI18n();
  const t = lang.first_project_guide;
  const { isPhysical } = useGuideExample();
  const startRun = useFirstProjectGuideStore((state) => state.startRun);
  const isGoAvailable = useControlAvailable(GO_BUTTON_ID, isPhysical);
  const go = lang.tutorial.newInterface.start_work;
  const handoff = sprintf(t.handoff, { go, start: lang.monitor.go });

  return (
    <>
      {/* using Go is the cue: the guide waits on the next page while the Dashboard runs the job */}
      {isPhysical && (
        <ControlSpotlight
          // a press on an unavailable Go only shows why; it moves nothing on
          onUse={() => isControlAvailable(GO_BUTTON_ID) && startRun()}
          targetId={GO_BUTTON_ID}
        />
      )}
      <ControlsFigure caption={handoff} />
      <p className={styles.safe}>{t.ready_line}</p>
      {isPhysical && !isGoAvailable && <p className={styles.hint}>{sprintf(t.handoff_unavailable, { go })}</p>}
    </>
  );
};

export default ReviewPage;
