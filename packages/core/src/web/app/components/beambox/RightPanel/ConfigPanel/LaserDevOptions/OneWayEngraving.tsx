import React, { memo, useCallback } from 'react';

import { Switch } from 'antd';
import classNames from 'classnames';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { writeData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import styles from '../Block.module.scss';
import { initState } from '../initState';

interface Props {
  /** the reverse switch stays a dev option */
  showReverse?: boolean;
}

const OneWayEngraving = ({ showReverse = true }: Props) => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const { change, oneWayEngraving, oneWayEngravingReverse } = useConfigPanelStore();

  const handleToggle = useCallback(
    (key: 'oneWayEngraving' | 'oneWayEngravingReverse', val: boolean) => {
      const selectedLayers = layerManager.getSelectedLayers();

      change({ [key]: val });

      const batchCmd = new history.BatchCommand(`Change ${key} toggle`);

      selectedLayers.forEach((layerName) => writeData(layerName, key, val, { batchCmd }));
      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    },
    [change],
  );

  return (
    <>
      <div className={classNames(styles.panel, styles.switch)}>
        <label className={styles.title} htmlFor="one-way-engraving">
          {t.one_way_engraving}
        </label>
        <Switch
          checked={oneWayEngraving.value}
          className={styles.switch}
          id="one-way-engraving"
          onChange={(val) => handleToggle('oneWayEngraving', val)}
          size="small"
        />
      </div>
      {showReverse && oneWayEngraving.value && (
        <div className={classNames(styles.panel, styles.switch)}>
          <label className={styles.title} htmlFor="one-way-engraving-reverse">
            Reverse Direction
          </label>
          <Switch
            checked={oneWayEngravingReverse.value}
            className={styles.switch}
            id="one-way-engraving-reverse"
            onChange={(val) => handleToggle('oneWayEngravingReverse', val)}
            size="small"
          />
        </div>
      )}
    </>
  );
};

export default memo(OneWayEngraving);
