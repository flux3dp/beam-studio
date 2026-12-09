import React, { memo } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Switch, Tooltip } from 'antd';
import classNames from 'classnames';

import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';
import initState from './initState';
import { applyHighQuality, getHighQualityChanges } from './sideEffects';

const HighQualityBlock = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const { change, highQuality, module } = useConfigPanelStore();
  const workarea = useWorkarea();

  const handleToggle = () => {
    const newVal = !highQuality.value;

    // in the modal the side effects are staged in the panel state, the layer is written on save
    change(type === 'modal' ? getHighQualityChanges(newVal, workarea, module.value) : { highQuality: newVal });

    if (type === 'modal') return;

    eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);

    const batchCmd = new history.BatchCommand('Toggle high quality');

    layerManager.getSelectedLayers().forEach((layerName) => {
      applyHighQuality(getLayerByName(layerName)!, newVal, workarea, batchCmd);
    });
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
    // applyHighQuality may also clear the layer's backlash, min padding and one-way engraving
    initState();
  };

  return type === 'panel-item' ? (
    <ObjectPanelItem.Item
      content={<Switch checked={highQuality.value} />}
      id="high_quality"
      label={t.high_quality}
      onClick={handleToggle}
    />
  ) : (
    <div className={classNames(styles.panel, styles.switch)}>
      <label className={styles.title} htmlFor="high_quality">
        {t.high_quality}
      </label>
      <Tooltip title={t.high_quality_desc}>
        <QuestionCircleOutlined className={styles.hint} />
      </Tooltip>
      <Switch
        checked={highQuality.value}
        className={classNames(styles.switch, { [styles.partial]: highQuality.hasMultiValue })}
        id="high_quality"
        onChange={handleToggle}
        size="small"
      />
    </div>
  );
};

export default memo(HighQualityBlock);
