import React, { use, useEffect, useMemo, useRef } from 'react';

import classNames from 'classnames';
import { funnel } from 'remeda';
import { sprintf } from 'sprintf-js';

import { handleExportClick } from '@core/app/actions/beambox/export/GoButton/handleExportClick';
import { usePreparingJob } from '@core/app/actions/beambox/export/GoButton/preparingJob';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import backgroundTasks from '@core/helpers/device/background';
import promarkButtonHandler from '@core/helpers/device/promark/promark-button-handler';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import DisabledReasonTooltip from './DisabledReasonTooltip';
import styles from './GoButton.module.scss';

interface Props {
  hasDiscoverdMachine: boolean;
}

const GoButton = ({ hasDiscoverdMachine }: Props): React.JSX.Element => {
  const busy = usePreparingJob();
  const lang = useI18n();
  const mode = useCanvasStore((state) => state.mode);
  const { selectedDevice } = use(CanvasContext);
  const shortcutHandler = useRef<() => void>(() => {});
  const throttledHandleExportClick = useMemo(
    () => funnel(handleExportClick(lang), { minGapMs: 2000, triggerAt: 'start' }),
    [lang],
  );

  useEffect(() => shortcuts.on(['F2'], () => shortcutHandler.current()), []);

  useEffect(() => {
    promarkButtonHandler.setExportFn(handleExportClick(lang));
  }, [lang]);

  useEffect(() => {
    // The top bar's default device is set straight into CanvasContext, without SET_SELECTED_DEVICE
    backgroundTasks.setDevice(selectedDevice);
  }, [selectedDevice]);

  // Why the button is unavailable; the mode wins when there is also no machine
  const modeNames: Record<Exclude<CanvasMode, CanvasMode.Draw>, string> = {
    [CanvasMode.AutoFocus]: lang.beambox.banner.autofocus1,
    [CanvasMode.CurveEngraving]: lang.beambox.banner.curve_engraving,
    [CanvasMode.PathPreview]: lang.beambox.preview_modes?.preview ?? lang.topbar.task_preview,
  };
  let disabledReason: null | string = null;

  if (mode !== CanvasMode.Draw) {
    disabledReason = sprintf(lang.topbar.job_disabled_in_mode, modeNames[mode]);
  } else if (!hasDiscoverdMachine) {
    disabledReason = sprintf(lang.topbar.no_machine_for_action, lang.topbar.menu.add_new_machine);
  }

  const isDisabled = disabledReason !== null;

  useEffect(() => {
    // F2 follows the button: nothing happens while it is unavailable
    shortcutHandler.current = isDisabled ? () => {} : throttledHandleExportClick.call;
  }, [isDisabled, throttledHandleExportClick]);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    if (isDisabled) {
      // a tap only shows the reason (the tooltip); it does not reach the top bar either
      event.stopPropagation();

      return;
    }

    throttledHandleExportClick.call();
  };

  return (
    <DisabledReasonTooltip actionName={lang.tutorial.newInterface.start_work} reason={busy ? null : disabledReason}>
      {(reasonProps) => (
        <button
          {...reasonProps}
          aria-busy={busy}
          aria-label={lang.tutorial.newInterface.start_work}
          className={classNames(styles.button, { [styles.disabled]: isDisabled })}
          // the first project guide moves focus here (FirstProjectGuide/utils/focusControl.ts)
          id="topbar-go"
          onClick={handleClick}
          title={isDisabled ? undefined : `${lang.tutorial.newInterface.start_work} (F2)`}
          type="button"
        >
          <span aria-hidden className={styles.icon}>
            {busy ? <span className={styles.spinner} /> : <TopBarIcons.Go />}
          </span>
          <span className={styles.label}>{lang.tutorial.newInterface.start_work}</span>
        </button>
      )}
    </DisabledReasonTooltip>
  );
};

export default GoButton;
