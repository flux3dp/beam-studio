import React, { use, useEffect, useRef } from 'react';

import classNames from 'classnames';
import { funnel } from 'remeda';

import { handleExportClick } from '@core/app/actions/beambox/export/GoButton/handleExportClick';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { CanvasContext } from '@core/app/contexts/CanvasContext';
import TopBarIcons from '@core/app/icons/top-bar/TopBarIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import backgroundTasks from '@core/helpers/device/background';
import promarkButtonHandler from '@core/helpers/device/promark/promark-button-handler';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import styles from './GoButton.module.scss';

interface Props {
  hasDiscoverdMachine: boolean;
}

const GoButton = ({ hasDiscoverdMachine }: Props): React.JSX.Element => {
  const lang = useI18n();
  const mode = useCanvasStore((state) => state.mode);
  const { selectedDevice } = use(CanvasContext);
  const shortcutHandler = useRef<() => void>(() => {});
  const throttledHandleExportClick = funnel(handleExportClick(lang), { minGapMs: 2000, triggerAt: 'start' });

  useEffect(() => shortcuts.on(['F2'], () => shortcutHandler.current()), []);

  useEffect(() => {
    shortcutHandler.current = throttledHandleExportClick.call;
  }, [throttledHandleExportClick]);

  useEffect(() => {
    promarkButtonHandler.setExportFn(handleExportClick(lang));
  }, [lang]);

  useEffect(() => {
    // The top bar's default device is set straight into CanvasContext, without SET_SELECTED_DEVICE
    backgroundTasks.setDevice(selectedDevice);
  }, [selectedDevice]);

  const isDisabled = !hasDiscoverdMachine || mode !== CanvasMode.Draw;

  return (
    <button
      aria-label={lang.tutorial.newInterface.start_work}
      className={classNames(styles.button, { [styles.disabled]: isDisabled })}
      disabled={isDisabled}
      onClick={throttledHandleExportClick.call}
      title={`${lang.tutorial.newInterface.start_work} (F2)`}
      type="button"
    >
      <TopBarIcons.Go />
      <span className={styles.label}>{lang.tutorial.newInterface.start_work}</span>
    </button>
  );
};

export default GoButton;
