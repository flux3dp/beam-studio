import type { ReactNode } from 'react';
import React, { use, useEffect, useRef, useState } from 'react';

import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import ExportFuncs from '@core/app/actions/beambox/export-funcs';
import { TimeEstimationButtonContext } from '@core/app/contexts/TimeEstimationButtonContext';
import WorkareaIcons from '@core/app/icons/workarea/WorkareaIcons';
import { KerfError } from '@core/app/svgedit/kerf/error';
import FormatDuration from '@core/helpers/duration-formatter';
import { isCanvasEmpty } from '@core/helpers/layer/checkContent';
import useI18n from '@core/helpers/useI18n';
import webNeedConnectionWrapper from '@core/helpers/web-need-connection-helper';

import styles from './TimeEstimationButton.module.scss';

// thrown by ExportFuncs.estimateTime when the conversion was cancelled or already showed its own error
const NO_TASK_CODE_ERROR = 'estimateTime: No task code blob';

const TimeEstimationButton = (): ReactNode => {
  const lang = useI18n();
  const t = lang.canvas_control;
  const { estimatedTime, getGeneration, setEstimatedTime } = use(TimeEstimationButtonContext);
  const [isCalculating, setIsCalculating] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const isCalculatingRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const durationText =
    estimatedTime === null ? null : sprintf(t.estimated_duration, FormatDuration(Math.max(estimatedTime, 1)));

  // the announcement is for the result just calculated; an edit clears it with the result
  useEffect(() => {
    if (estimatedTime === null) setAnnouncement('');
  }, [estimatedTime]);

  const calculateEstimatedTime = async () => {
    if (isCalculatingRef.current) return;

    if (isCanvasEmpty({ clearSelection: false })) return;

    isCalculatingRef.current = true;

    try {
      await webNeedConnectionWrapper(async () => {
        const generation = getGeneration();

        setIsCalculating(true);

        try {
          const time = await ExportFuncs.estimateTime();

          // an edit happened while calculating: this result belongs to an earlier design
          if (generation !== getGeneration()) return;

          setEstimatedTime(time);
          setAnnouncement(sprintf(t.estimated_duration, FormatDuration(Math.max(time, 1))));
        } catch (error) {
          if (error instanceof KerfError) {
            error.reportOnce((message) => alertCaller.popUpError({ message }));
          } else if (!(error instanceof Error && error.message === NO_TASK_CODE_ERROR)) {
            console.error('Failed to estimate time', error);
            alertCaller.popUpError({ message: t.estimate_failed });
          }
        }
      });
    } finally {
      isCalculatingRef.current = false;
      setIsCalculating(false);

      // focus went to the body when the progress dialog closed
      if (document.activeElement === document.body && buttonRef.current?.isConnected) buttonRef.current.focus();
    }
  };

  const getLabel = () => {
    if (isCalculating) return lang.beambox.popup.progress.calculating;

    return durationText ?? t.calculate;
  };

  return (
    <>
      <button
        aria-busy={isCalculating}
        aria-label={durationText && !isCalculating ? `${durationText}, ${t.calculate}` : undefined}
        className={styles.button}
        onClick={calculateEstimatedTime}
        ref={buttonRef}
        type="button"
      >
        <span aria-hidden className={styles.icon}>
          <WorkareaIcons.Time />
        </span>
        <span className={styles.label}>{getLabel()}</span>
      </button>
      <span aria-live="polite" className={styles['visually-hidden']}>
        {announcement}
      </span>
    </>
  );
};

export default TimeEstimationButton;
