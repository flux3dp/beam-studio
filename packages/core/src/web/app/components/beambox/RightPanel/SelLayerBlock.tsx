import type { ReactNode } from 'react';
import React, { memo } from 'react';

import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import Select from '@core/app/widgets/AntdSelect';
import useI18n from '@core/helpers/useI18n';

import styles from './Block.module.scss';
import useSelectionLayer from './useSelectionLayer';

const defaultOption = ' ';

function SelLayerBlock(): ReactNode {
  const lang = useI18n().beambox.right_panel.layer_panel;
  const { currentLayer, hasSelection, layerNames, moveTo } = useSelectionLayer();

  if (!hasSelection) {
    return null;
  }

  if (layerNames.length === 1) {
    return null;
  }

  const displayValue = currentLayer ?? defaultOption;
  const options: Array<{ label: string; value: string }> = [];

  if (displayValue === defaultOption) {
    options.push({ label: lang.move_elems_to, value: defaultOption });
  }

  layerNames.forEach((layerName) => options.push({ label: toDisplayLayerName(layerName), value: layerName }));

  const onChange = (value: string) => {
    if (value !== defaultOption) moveTo(value);
  };

  return (
    <div className={styles.container}>
      <span className={styles.label}>{lang.move_elems_to}</span>
      <Select
        className={styles.select}
        data-testid="move-layer-select"
        disabled={options.length < 2}
        onChange={onChange}
        options={options}
        value={displayValue}
      />
    </div>
  );
}

export default memo(SelLayerBlock);
