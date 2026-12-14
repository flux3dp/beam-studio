import React, { useMemo } from 'react';

import { ExportOutlined } from '@ant-design/icons';
import { Switch } from 'antd';
import classNames from 'classnames';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { writeData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './Block.module.scss';
import GuideLabel from './guide/GuideLabel';
import initState from './initState';

const CurveEngravingZHighSpeed = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }) => {
  const {
    beambox: {
      right_panel: { laser_panel: t },
    },
    welcome_page: { help_center },
  } = useI18n();
  const {
    ceZHighSpeed: { hasMultiValue, value },
    change,
  } = useConfigPanelStore();
  const checked = useMemo(() => value || hasMultiValue, [value, hasMultiValue]);

  const handleToggle = () => {
    change({ ceZHighSpeed: !checked });

    // ConfigPanel writes the layers on save, so cancelling the modal leaves them untouched
    if (type === 'modal') return;

    const batchCmd = new history.BatchCommand('Change curve engraving z speed limit');

    useLayerStore
      .getState()
      .selectedLayers.forEach((layerName) => writeData(layerName, 'ceZHighSpeed', !checked, { batchCmd }));
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
  };

  return (
    <div className={classNames(styles.panel, styles.switch)}>
      <span className={styles.title}>
        <GuideLabel htmlFor="curve-engraving-z-high-speed" title={t.ce_z_high_speed} topic="curveZ" />
        <button
          aria-label={help_center.visit_help_center}
          className={styles.icon}
          onClick={() => browser.open(t.ce_z_high_speed_link)}
          type="button"
        >
          <ExportOutlined />
        </button>
      </span>
      <Switch
        checked={checked}
        className={styles.switch}
        id="curve-engraving-z-high-speed"
        onChange={handleToggle}
        size="small"
      />
    </div>
  );
};

export default CurveEngravingZHighSpeed;
