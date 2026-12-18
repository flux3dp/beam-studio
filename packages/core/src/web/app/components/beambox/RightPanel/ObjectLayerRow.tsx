import React from 'react';

import { EyeInvisibleOutlined, LockOutlined } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import Select from '@core/app/widgets/AntdSelect';
import { getData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import ColorBlock from './ColorBlock';
import { getLayerRows } from './getLayerRows';
import LayerPosition from './LayerPosition';
import styles from './ObjectLayerRow.module.scss';
import useSelectionLayer from './useSelectionLayer';

const SELECT_ID = 'object-layer-select';

// Read color settings only for mounted labels, not every destination on each edit.
const LayerColor = ({ group }: { group: SVGGElement }) => {
  const color = getData(group, 'fullcolor') ? 'fullcolor' : (getData(group, 'color') ?? '#333333');

  return <ColorBlock color={color} size="mini" />;
};

/** The Objects panel's "Layer" row: which layer the selection is on, and a selector to move it. Desktop only. */
const ObjectLayerRow = (): null | React.JSX.Element => {
  const lang = useI18n();
  const { beambox, object_list: objects } = lang;
  const bar = getLayerColorBarLabels(lang);
  const { laser_panel: laser, layer_panel: panel } = beambox.right_panel;
  const layers = useLayerStore((state) => state.layers);
  const { currentLayer, hasSelection, isMixed, moveTo } = useSelectionLayer();

  if (!hasSelection) return null;

  const label = panel.layers.layer;
  const options = getLayerRows(layers).map(({ layer, position }) => {
    const name = layer.getName();
    const displayName = layer.getDisplayName();
    const group = layer.getGroup();
    const locked = group.getAttribute('data-lock') === 'true';
    const hidden = position === null;
    const action =
      name === currentLayer
        ? sprintf(bar.current_layer, displayName)
        : sprintf(objects.move_to_layer, { name: displayName });

    return {
      label: (
        <span className={styles.option}>
          {hidden && <EyeInvisibleOutlined aria-label={objects.layer_hidden} title={objects.layer_hidden} />}
          {!hidden && layers.length > 1 && <LayerPosition position={position} />}
          <LayerColor group={group} />
          <span className={styles.name}>{displayName}</span>
          {locked && <LockOutlined aria-label={objects.layer_locked} title={objects.layer_locked} />}
        </span>
      ),
      title: action,
      value: name,
    };
  });

  if (options.length < 2) {
    return (
      <div className={styles.row}>
        <span className={styles.label}>{label}</span>
        <div className={styles.value}>{options[0]?.label}</div>
      </div>
    );
  }

  return (
    <div className={styles.row}>
      <label className={styles.label} htmlFor={SELECT_ID}>
        {label}
        <span className={styles.move}>{bar.move_to}</span>
      </label>
      <Select
        className={styles.select}
        dropdownRender={(menu) => (
          <>
            <div className={styles.hint}>{panel.processing_order_hint}</div>
            {menu}
          </>
        )}
        id={SELECT_ID}
        onChange={moveTo}
        options={options}
        placeholder={isMixed ? laser.multi_layer : bar.move_to}
        size="small"
        value={options.find((option) => option.value === currentLayer)?.value}
      />
    </div>
  );
};

export default ObjectLayerRow;
