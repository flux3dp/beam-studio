import React, { memo, useMemo } from 'react';

import { Switch } from 'antd';
import classNames from 'classnames';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import isDev from '@core/helpers/is-dev';
import { writeData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';
import GuideLabel from './guide/GuideLabel';
import initState from './initState';
import NumberBlock from './NumberBlock';

// TODO: add tests
const FocusBlock = ({
  isPromark = false,
  type = 'default',
}: {
  isPromark?: boolean;
  type?: 'default' | 'modal' | 'panel-item';
}): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const { change, focus, focusReverse, focusStep, focusStepReverse, repeat } = useConfigPanelStore();
  const isDevMode = useMemo(() => isDev(), []);

  const focusStepMax = useMemo(() => {
    if (isDevMode) return 40;

    if (repeat.value <= 1) {
      return 10;
    }

    return 10 / (repeat.value - 1);
  }, [repeat, isDevMode]);

  const toggleBoolean = (key: 'focusReverse' | 'focusStepReverse') => {
    const value = !useConfigPanelStore.getState()[key].value;

    change({ [key]: value });

    if (type === 'modal') return;

    const batchCmd = new history.BatchCommand(`Toggle ${key}`);

    useLayerStore.getState().selectedLayers.forEach((layerName) => writeData(layerName, key, value, { batchCmd }));
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
  };

  const toggleFocusAdjust = () => {
    const value = -focus.value;

    change({ focus: value });

    if (type === 'modal') return;

    const batchCmd = new history.BatchCommand('Toggle focus adjustment');

    layerManager.getSelectedLayers().forEach((layerName) => writeData(layerName, 'focus', value, { batchCmd }));
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
  };

  const toggleFocusStep = () => {
    const value = -focusStep.value;

    change({ focusStep: value });

    if (type === 'modal') return;

    const batchCmd = new history.BatchCommand('Toggle focus step');

    useLayerStore
      .getState()
      .selectedLayers.forEach((layerName) => writeData(layerName, 'focusStep', value, { batchCmd }));
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
  };

  return (
    <>
      <div className={styles.block}>
        <div className={classNames(styles.panel, styles.switch)}>
          <span className={styles.title}>
            <GuideLabel htmlFor="lower-focus" title={t.lower_focus} topic="lowerFocus" />
          </span>
          <Switch
            checked={focus.value > 0}
            className={styles.switch}
            id="lower-focus"
            onChange={toggleFocusAdjust}
            size="small"
          />
        </div>
        {isDevMode && isPromark && focus.value >= 0 && (
          <div className={classNames(styles.panel, styles.switch)}>
            <span className={styles.title}>
              <GuideLabel htmlFor="lower-focus-rev" title={t.reverse} topic="reverse" />
            </span>
            <Switch
              checked={focusReverse.value}
              className={styles.switch}
              id="lower-focus-rev"
              onChange={() => toggleBoolean('focusReverse')}
              size="small"
            />
          </div>
        )}
        {focus.value >= 0 && (
          <NumberBlock
            configKey="focus"
            guide="lowerFocus"
            id="focus-adjustment"
            lightTitle
            max={isDevMode ? 40 : 10}
            min={0.01}
            precision={2}
            title={t.guide.offset}
            type={type}
            unit="mm"
          />
        )}
      </div>
      {repeat.value > 1 && (
        <div className={styles.block}>
          <div className={classNames(styles.panel, styles.switch)}>
            <span className={styles.title}>
              <GuideLabel htmlFor="focus-step-toggle" title={t.stepwise_focusing} topic="focusStep" />
            </span>
            <Switch
              checked={focusStep.value > 0}
              className={styles.switch}
              id="focus-step-toggle"
              onChange={toggleFocusStep}
              size="small"
            />
          </div>
          {isDevMode && isPromark && focusStep.value >= 0 && (
            <div className={classNames(styles.panel, styles.switch)}>
              <span className={styles.title}>
                <GuideLabel htmlFor="focus-step-rev" title={t.reverse} topic="reverse" />
              </span>
              <Switch
                checked={focusStepReverse.value}
                className={styles.switch}
                id="focus-step-rev"
                onChange={() => toggleBoolean('focusStepReverse')}
                size="small"
              />
            </div>
          )}
          {focusStep.value >= 0 && (
            <NumberBlock
              configKey="focusStep"
              guide="focusStep"
              id="focus-step"
              lightTitle
              max={focusStepMax}
              min={0.01}
              precision={2}
              title={t.z_step}
              type={type}
              unit="mm"
            />
          )}
        </div>
      )}
    </>
  );
};

export default memo(FocusBlock);
