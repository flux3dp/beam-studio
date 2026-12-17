import React, { memo } from 'react';

import { Switch } from 'antd';
import classNames from 'classnames';

import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';
import GuideLabel from './guide/GuideLabel';
import initState from './initState';

const ScoreOnlyBlock = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element => {
  const t = useI18n().beambox.right_panel.laser_panel;
  const label = t.score_only;
  const { change, scoreOnly } = useConfigPanelStore();

  const handleToggle = () => {
    const value = !scoreOnly.value;

    change({ scoreOnly: value });

    if (type === 'modal') return;

    const batchCmd = new history.BatchCommand('Toggle Score Only');

    for (const name of layerManager.getSelectedLayers()) {
      const layer = getLayerByName(name);

      if (layer) writeDataLayer(layer, 'scoreOnly', value, { batchCmd });
    }
    batchCmd.onAfter = initState;
    undoManager.addCommandToHistory(batchCmd);
  };

  return type === 'panel-item' ? (
    <ObjectPanelItem.Item
      content={<Switch checked={scoreOnly.value} />}
      id="score_only"
      label={label}
      onClick={handleToggle}
    />
  ) : (
    <div className={classNames(styles.panel, styles.switch)}>
      <span className={styles.title}>
        <GuideLabel htmlFor="score_only" title={label} topic="scoreOnly" />
      </span>
      <Switch
        checked={scoreOnly.value}
        className={classNames(styles.switch, { [styles.partial]: scoreOnly.hasMultiValue })}
        id="score_only"
        onChange={handleToggle}
        size="small"
      />
    </div>
  );
};

export default memo(ScoreOnlyBlock);
