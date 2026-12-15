import { memo, useMemo } from 'react';

import classNames from 'classnames';
import { pick } from 'remeda';
import { useShallow } from 'zustand/shallow';

import type { EngraveDpiValue } from '@core/app/constants/resolutions';
import { defaultEngraveDpiOptions, dpiValueMap, valueDpiMap } from '@core/app/constants/resolutions';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import Select from '@core/app/widgets/AntdSelect';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { switchPresetDpiGroup } from '@core/helpers/materials/material-apply';
import useI18n from '@core/helpers/useI18n';

import ObjectPanelItem from '../ObjectPanelItem';

import styles from './DpiBlock.module.scss';
import initState from './initState';
import ParameterHelp, { ParameterLabel } from './ParameterHelp';
import { applyDpiOverrides } from './sideEffects';

const DpiBlock = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }) => {
  const lang = useI18n();
  const workarea = useWorkarea();
  const options = useMemo(() => {
    const options = getWorkarea(workarea).engraveDpiOptions ?? defaultEngraveDpiOptions;

    return options.map((dpiLabel) => {
      const value = dpiValueMap[dpiLabel];

      return { label: `${value} DPI`, value };
    });
  }, [workarea]);
  const { change, dpi } = useConfigPanelStore(useShallow(pick(['dpi', 'change'])));

  const dpiNumber = useMemo(() => dpiValueMap[dpi.value], [dpi.value]);
  const handleChange = (value: number) => {
    const newDpi = valueDpiMap[value as EngraveDpiValue];

    if (!dpi.hasMultiValue && newDpi === dpi.value) return;

    change({ dpi: newDpi });

    if (type !== 'modal') {
      const batchCmd = new history.BatchCommand('Change layers dpi');
      let shouldInitState = false;

      layerManager.getSelectedLayers().forEach((layerName) => {
        const layer = layerManager.getLayerElementByName(layerName);

        if (!layer) return;

        writeDataLayer(layer, 'dpi', newDpi, { batchCmd });

        // New mode: presets in a per-DPI group switch to the member declaring the new dpi
        if (switchPresetDpiGroup(layer, newDpi, { batchCmd })) shouldInitState = true;

        shouldInitState = applyDpiOverrides(layer, dpi.value, newDpi, workarea, batchCmd) || shouldInitState;
      });

      if (shouldInitState) {
        initState();
      }

      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    }
  };

  const content = (
    <div className={classNames(styles.panel, styles[type])}>
      <span className={styles.title}>
        <ParameterLabel title={lang.resolution.title}>
          <ParameterHelp description={lang.beambox.right_panel.laser_panel.dpi_desc} title={lang.resolution.title} />
        </ParameterLabel>
      </span>
      <div className={styles['dpi-field']}>
        <span aria-hidden className={styles.measure}>
          {options.reduce((longest, { label }) => (label.length > longest.length ? label : longest), '')}
        </span>
        <Select
          className={styles.select}
          id="dpi-select"
          onChange={handleChange}
          options={options}
          placeholder="-"
          value={dpi.hasMultiValue ? undefined : dpiNumber}
        />
      </div>
    </div>
  );

  return type === 'panel-item' ? (
    <ObjectPanelItem.Select
      description={lang.beambox.right_panel.laser_panel.dpi_desc}
      id="dpi"
      label={lang.resolution.title}
      onChange={handleChange}
      options={options}
      selected={dpi.hasMultiValue ? undefined : { label: `${dpiNumber} DPI`, value: dpiNumber }}
    />
  ) : (
    content
  );
};

export default memo(DpiBlock);
