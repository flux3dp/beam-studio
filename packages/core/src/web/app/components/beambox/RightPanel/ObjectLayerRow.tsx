import React from 'react';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import Select from '@core/app/widgets/AntdSelect';
import { getData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import ColorBlock from './ColorBlock';
import styles from './ObjectLayerRow.module.scss';
import useSelectionLayer from './useSelectionLayer';

const SELECT_ID = 'object-layer-select';

const LayerLabel = ({ name }: { name: string }): React.JSX.Element => {
  const layerElement = layerManager.getLayerElementByName(name);
  const isFullColor = layerElement ? getData(layerElement, 'fullcolor') : false;
  const color = (layerElement && getData(layerElement, 'color')) ?? '#333333';

  return (
    <span className={styles.option}>
      <ColorBlock color={isFullColor ? 'fullcolor' : color} size="mini" />
      <span className={styles.name}>{toDisplayLayerName(name)}</span>
    </span>
  );
};

/** The Objects panel's "Layer" row: which layer the selection is on, and a selector to move it. Desktop only. */
const ObjectLayerRow = (): null | React.JSX.Element => {
  const lang = useI18n().beambox.right_panel;

  // re-render the swatches when layer colours or names change
  useLayerStore((state) => state.layers);

  const { currentLayer, hasSelection, isMixed, layerNames, moveTo } = useSelectionLayer();

  if (!hasSelection) return null;

  const label = lang.layer_panel.layers.layer;

  if (layerNames.length < 2) {
    const name = currentLayer ?? layerNames[0];

    return (
      <div className={styles.row}>
        <span className={styles.label}>{label}</span>
        <div className={styles.value}>{name && <LayerLabel name={name} />}</div>
      </div>
    );
  }

  return (
    <div className={styles.row}>
      <label className={styles.label} htmlFor={SELECT_ID}>
        {label}
      </label>
      <Select
        className={styles.select}
        id={SELECT_ID}
        onChange={(value: string) => moveTo(value)}
        options={layerNames.map((name) => ({ label: <LayerLabel name={name} />, value: name }))}
        placeholder={lang.laser_panel.multi_layer}
        size="small"
        value={isMixed || !currentLayer ? undefined : currentLayer}
      />
    </div>
  );
};

export default ObjectLayerRow;
