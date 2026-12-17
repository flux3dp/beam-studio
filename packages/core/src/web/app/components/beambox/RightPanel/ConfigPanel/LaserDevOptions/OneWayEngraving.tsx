import React, { memo, useCallback } from 'react';

import { Switch } from 'antd';
import classNames from 'classnames';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { writeData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import styles from '../Block.module.scss';
import GuideLabel from '../guide/GuideLabel';
import { initState } from '../initState';

interface Props {
  /** the reverse switch stays a dev option */
  showReverse?: boolean;
  type?: 'default' | 'modal' | 'panel-item';
}

const OneWayEngraving = ({ showReverse = true, type = 'default' }: Props) => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const { change, oneWayEngraving, oneWayEngravingReverse } = useConfigPanelStore();

  const handleToggle = useCallback(
    (key: 'oneWayEngraving' | 'oneWayEngravingReverse', val: boolean) => {
      change({ [key]: val });

      // the modal writes the layers on save (ConfigPanel onSave)
      if (type === 'modal') return;

      eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);

      const batchCmd = new history.BatchCommand(`Change ${key} toggle`);

      layerManager.getSelectedLayers().forEach((layerName) => writeData(layerName, key, val, { batchCmd }));
      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    },
    [change, type],
  );

  return (
    <>
      <div className={classNames(styles.panel, styles.switch)}>
        <span className={styles.title}>
          <GuideLabel htmlFor="one-way-engraving" title={t.one_way_engraving} topic="oneWay" />
        </span>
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
          <span className={styles.title}>
            <GuideLabel htmlFor="one-way-engraving-reverse" title={t.reverse} topic="reverse" />
          </span>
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
