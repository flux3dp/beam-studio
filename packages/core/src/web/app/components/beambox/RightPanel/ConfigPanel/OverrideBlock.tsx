import type { ReactNode } from 'react';
import React, { memo } from 'react';

import { QuestionCircleOutlined } from '@ant-design/icons';
import { Switch, Tooltip } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { timeRelatedConfigs } from '@core/helpers/layer/layer-config-helper';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type { ConfigKeyTypeMap } from '@core/interfaces/ILayerConfig';

import styles from './Block.module.scss';
import initState from './initState';
import type { OverrideContext } from './sideEffects';

interface Props {
  /** the side effect writing the override and its value to one layer */
  apply: (layer: Element, enabled: boolean, workarea: WorkAreaModel, batchCmd?: IBatchCommand) => void;
  /** value the backends use while the override is off, shown under the switch; null to show nothing */
  auto: null | number;
  /** the input of the overridden value, shown while the override is on */
  children: ReactNode;
  configKey: 'backlashOverride' | 'minPaddingOverride';
  /** the same side effect as changes of the panel state, for the modal */
  getChanges: (enabled: boolean, workarea: WorkAreaModel, context: OverrideContext) => Partial<ConfigKeyTypeMap>;
  id: string;
  title: string;
  tooltip: string;
  type?: 'default' | 'modal' | 'panel-item';
}

/**
 * A switch that lets the layer override a value the backends otherwise pick themselves. The input
 * only shows while the override is on, and not for a selection that disagrees on it: the input
 * writes to every selected layer, including those whose override is off.
 */
const OverrideBlock = ({
  apply,
  auto,
  children,
  configKey,
  getChanges,
  id,
  title,
  tooltip,
  type = 'default',
}: Props): React.JSX.Element => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const { change, [configKey]: override, highQuality, module, speed } = useConfigPanelStore();
  const workarea = useWorkarea();
  const isOn = override.value && !override.hasMultiValue;

  const handleToggle = () => {
    const newVal = !override.value;

    if (type === 'modal') {
      // the modal writes the layer on save, so the side effect is staged in the panel state
      change(
        getChanges(newVal, workarea, { highQuality: highQuality.value, module: module.value, speed: speed.value }),
      );

      return;
    }

    change({ [configKey]: newVal });

    if (timeRelatedConfigs.has(configKey)) {
      eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);
    }

    const batchCmd = new history.BatchCommand(`Toggle ${configKey}`);

    layerManager.getSelectedLayers().forEach((layerName) => {
      apply(getLayerByName(layerName)!, newVal, workarea, batchCmd);
    });
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
    // the side effect also rewrites the overridden value
    initState();
  };

  if (type === 'panel-item') {
    return (
      <>
        <ObjectPanelItem.Item
          content={<Switch checked={override.value} />}
          id={id}
          label={title}
          onClick={handleToggle}
        />
        {isOn && children}
      </>
    );
  }

  return (
    <>
      <div className={styles.block}>
        <div className={classNames(styles.panel, styles.switch)}>
          <label className={styles.title} htmlFor={id}>
            {title}
          </label>
          <Tooltip title={tooltip}>
            <QuestionCircleOutlined className={styles.hint} />
          </Tooltip>
          <Switch
            checked={override.value}
            className={classNames(styles.switch, { [styles.partial]: override.hasMultiValue })}
            id={id}
            onChange={handleToggle}
            size="small"
          />
        </div>
        {!override.value && auto !== null && (
          <div className={classNames(styles.panel, styles.caption)}>{sprintf(t.override_auto, auto)}</div>
        )}
      </div>
      {isOn && children}
    </>
  );
};

export default memo(OverrideBlock);
