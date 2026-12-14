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
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';
import initState from './initState';

const CommonLineBlock = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element => {
  const { common_line: label, common_line_desc: hint } = useI18n().beambox.right_panel.laser_panel;
  const { change, commonLine, kerf } = useConfigPanelStore();
  const disabled = Boolean(kerf.value || kerf.hasMultiValue);
  const checked = !disabled && commonLine.value;

  const handleToggle = () => {
    if (disabled) return;

    const value = !checked;

    change({ commonLine: value });

    if (type === 'modal') return;

    const batchCmd = new history.BatchCommand('Toggle common-line cutting');

    for (const name of layerManager.getSelectedLayers()) {
      const layer = getLayerByName(name);

      if (layer) writeDataLayer(layer, 'commonLine', value, { batchCmd });
    }
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
    eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);
  };

  const toggle = (
    <Switch
      aria-description={hint}
      aria-label={label}
      checked={checked}
      className={classNames(styles.switch, { [styles.partial]: commonLine.hasMultiValue })}
      disabled={disabled}
      id={type === 'panel-item' ? undefined : 'common_line'}
      onChange={type === 'panel-item' ? undefined : handleToggle}
      size={type === 'panel-item' ? 'default' : 'small'}
    />
  );

  return type === 'panel-item' ? (
    <ObjectPanelItem.Item content={toggle} id="common_line" label={label} onClick={handleToggle} />
  ) : (
    <div className={classNames(styles.panel, styles.switch)}>
      <label className={styles.title} htmlFor="common_line">
        {label}
      </label>
      <Tooltip title={hint}>
        <QuestionCircleOutlined className={styles.hint} tabIndex={0} />
      </Tooltip>
      {toggle}
    </div>
  );
};

export default memo(CommonLineBlock);
