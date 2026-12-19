import React, { useMemo } from 'react';

import classNames from 'classnames';

import { getWorkarea } from '@core/app/constants/workarea-constants';
import Select from '@core/app/widgets/AntdSelect';
import UnitInput from '@core/app/widgets/UnitInput';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { getDefaultModule } from '@core/helpers/layer-module/layer-module-helper';
import { usePresetList } from '@core/helpers/presets/preset-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './Form.module.scss';
import type { textParams, TextSetting } from './TextSetting';

interface Props {
  className?: string;
  handleChange: (textSetting: TextSetting) => void;
  isInch: boolean;
  setting: TextSetting;
}

type Param = (typeof textParams)[number];

export default function TextSettingForm({ className, handleChange, isInch, setting }: Props): React.JSX.Element {
  const {
    beambox: {
      right_panel: { laser_panel: tLaserPanel },
    },
    material_test_generator: tMaterial,
  } = useI18n();
  const lengthUnit = isInch ? 'in/s' : 'mm/s';
  const workarea = useWorkarea();
  const presetList = usePresetList(workarea, getDefaultModule());
  const { maxSpeed, minSpeed } = getWorkarea(workarea);
  const dropdownOptions = useMemo(
    () => presetList.map(({ key, name }) => ({ label: name, value: key || name })),
    [presetList],
  );

  const handleSelectChange = (value: string) => {
    const targetPreset = presetList.find(({ key, name }) => (key || name) === value);

    handleChange({
      power: targetPreset?.power ?? 15,
      select: { label: targetPreset?.name || value, value },
      speed: targetPreset?.speed ?? 20,
    });
  };

  const handleValueChange = (key: Param, value: number) => {
    const { max, min } = key === 'power' ? { max: 100, min: 1 } : { max: maxSpeed, min: minSpeed };

    handleChange({
      ...setting,
      [key]: Math.min(max, Math.max(min, value)),
      select: { label: 'custom', value: 'custom' },
    });
  };

  return (
    <div className={classNames(styles.table, className)}>
      <div className={styles.textGrid}>
        <div className={styles.title}>{tMaterial.text_settings}</div>
        <div className={styles['sub-title']}>{tLaserPanel.strength}</div>
        <div className={styles['sub-title']}>{tLaserPanel.speed}</div>

        <Select
          className={styles.preset}
          // 'custom' (edited values) is not one of the presets, so name it here rather than show the raw value
          labelRender={({ label, value }) => {
            const name = value === 'custom' ? tLaserPanel.custom_preset : String(label ?? value);

            return <span title={name}>{name}</span>;
          }}
          onChange={handleSelectChange}
          options={dropdownOptions}
          value={setting.select.value}
        />
        <UnitInput
          addonAfter="%"
          className={styles.input}
          data-testid="text-power"
          key="text-power"
          max={100}
          min={1}
          onChange={(value) => handleValueChange('power', value!)}
          value={setting.power}
        />
        <UnitInput
          addonAfter={lengthUnit}
          className={styles.input}
          data-testid="text-speed"
          isInch={isInch}
          key="text-speed"
          max={maxSpeed}
          min={minSpeed}
          onChange={(value) => handleValueChange('speed', value!)}
          precision={4}
          step={isInch ? 25.4 : 1}
          value={setting.speed}
        />
      </div>
    </div>
  );
}
