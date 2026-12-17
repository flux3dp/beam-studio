import type { ReactNode } from 'react';
import React, { use, useEffect, useId, useRef, useState } from 'react';

import { UpOutlined } from '@ant-design/icons';
import { Popover } from 'antd';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import ExportFuncs from '@core/app/actions/beambox/export-funcs';
import LayerTimeBreakdown from '@core/app/components/beambox/LayerTimeBreakdown';
import { TimeEstimationButtonContext } from '@core/app/contexts/TimeEstimationButtonContext';
import WorkareaIcons from '@core/app/icons/workarea/WorkareaIcons';
import { KerfError } from '@core/app/svgedit/kerf/error';
import selectionManager from '@core/app/svgedit/selection';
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
  const { estimatedTime, getGeneration, layerTimes, setEstimatedTime } = use(TimeEstimationButtonContext);
  const [isCalculating, setIsCalculating] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const isCalculatingRef = useRef(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const listId = useId();
  const [open, setOpen] = useState(false);
  const hasDetails = !isCalculating && estimatedTime !== null && Boolean(layerTimes?.length);
  const expanded = hasDetails && open;

  useEffect(() => {
    if (!hasDetails) setOpen(false);
  }, [hasDetails]);

  useEffect(() => {
    if (!expanded) return;

    // Hover does not transfer focus. Dismiss the list before Escape reaches canvas shortcuts.
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return;

      event.stopPropagation();

      if (document.getElementById(listId)?.contains(document.activeElement)) buttonRef.current?.focus();

      setOpen(false);
    };

    window.addEventListener('keydown', dismiss, true);

    return () => window.removeEventListener('keydown', dismiss, true);
  }, [expanded, listId]);

  const durationText =
    estimatedTime === null ? null : sprintf(t.estimated_duration, FormatDuration(Math.max(estimatedTime, 1)));

  // the announcement is for the result just calculated; an edit clears it with the result
  useEffect(() => {
    if (estimatedTime === null) setAnnouncement('');
  }, [estimatedTime]);

  const calculateEstimatedTime = async () => {
    if (isCalculatingRef.current) return;

    // A temporary selection holds its members outside their layers. Check and convert
    // the whole design with those members back in their original layers.
    const selection = selectionManager.isMultiSelecting ? selectionManager.getSelectedElements(true) : undefined;

    isCalculatingRef.current = true;

    try {
      if (isCanvasEmpty({ clearSelection: false })) return;

      await webNeedConnectionWrapper(async () => {
        const generation = getGeneration();

        setIsCalculating(true);

        try {
          const { fileTimeCost: time, layerTimes: layers } = await ExportFuncs.estimateTime();

          // an edit happened while calculating: this result belongs to an earlier design
          if (generation !== getGeneration()) return;

          setEstimatedTime(time, layers);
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

      if (
        selection?.length &&
        selectionManager.getSelectedElements() === selection &&
        selection.every((el) => el.isConnected)
      ) {
        selectionManager.multiSelect(selection);
      }

      // focus went to the body when the progress dialog closed
      if (document.activeElement === document.body && buttonRef.current?.isConnected) buttonRef.current.focus();
    }
  };

  const getLabel = () => {
    if (isCalculating) return lang.beambox.popup.progress.calculating;

    return durationText ?? t.calculate;
  };

  return (
    <Popover
      content={
        hasDetails &&
        layerTimes && (
          <div className={styles.breakdown} id={listId}>
            <LayerTimeBreakdown label={t.layer_times} layers={layerTimes} />
          </div>
        )
      }
      destroyTooltipOnHide
      getPopupContainer={(trigger) => trigger}
      mouseEnterDelay={0.15}
      mouseLeaveDelay={0.2}
      onOpenChange={setOpen}
      open={expanded}
      placement="top"
      title={t.layer_times}
      trigger={hasDetails ? ['hover', 'click'] : []}
    >
      <div
        className={styles.control}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
      >
        <button
          aria-busy={isCalculating}
          aria-label={durationText && !isCalculating ? `${durationText}, ${t.calculate}` : undefined}
          className={styles.button}
          onClick={(event) => {
            event.stopPropagation();
            setOpen(false);
            void calculateEstimatedTime();
          }}
          onFocus={(event) => {
            if (hasDetails && event.target.matches(':focus-visible')) setOpen(true);
          }}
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
        {hasDetails && (
          <button
            aria-controls={expanded ? listId : undefined}
            aria-expanded={expanded}
            aria-label={t.layer_times}
            className={styles.toggle}
            type="button"
          >
            <UpOutlined aria-hidden />
          </button>
        )}
      </div>
    </Popover>
  );
};

export default TimeEstimationButton;
