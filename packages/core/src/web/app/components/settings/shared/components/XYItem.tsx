import React from 'react';

import styles from '../styles/shared.module.scss';

import SettingFormItem from './SettingFormItem';
import { getSettingDescriptionId } from './settingIds';
import type { SettingUnitInputProps } from './SettingUnitInput';
import SettingUnitInput from './SettingUnitInput';

interface Props {
  /** Id of a note outside the row that also describes both inputs */
  describedBy?: string;
  description?: string;
  id: string;
  label: string;
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
  onChange: (axis: 'x' | 'y', value: number) => void;
  tooltip?: string;
  unitInputProps: Partial<SettingUnitInputProps>;
  values: [number, number];
}

const XYItem = ({
  describedBy: externalDescribedBy,
  description,
  id,
  label,
  maxX,
  maxY,
  minX,
  minY,
  onChange,
  tooltip,
  unitInputProps,
  values: [x, y],
}: Props): React.JSX.Element => {
  const describedBy =
    [description ? getSettingDescriptionId(id) : undefined, externalDescribedBy].filter(Boolean).join(' ') || undefined;

  return (
    <SettingFormItem description={description} id={id} label={label} tooltip={tooltip}>
      <div className={styles['xy-item']}>
        <div className={styles['xy-set']}>
          <span className={styles['xy-label']}>X</span>
          <SettingUnitInput
            {...unitInputProps}
            aria-describedby={describedBy}
            fieldLabel={`${label} X`}
            id={`${id}-x`}
            max={maxX}
            min={minX}
            onChange={(val) => onChange('x', val)}
            value={x}
          />
        </div>
        <div className={styles['xy-set']}>
          <span className={styles['xy-label']}>Y</span>
          <SettingUnitInput
            {...unitInputProps}
            aria-describedby={describedBy}
            fieldLabel={`${label} Y`}
            id={`${id}-y`}
            max={maxY}
            min={minY}
            onChange={(val) => onChange('y', val)}
            value={y}
          />
        </div>
      </div>
    </SettingFormItem>
  );
};

export default XYItem;
