import React, { useId } from 'react';

import type { ThemeConfig } from 'antd';

import { configPanelInputTheme } from '@core/app/constants/antd-config';
import type { UnitInputProps } from '@core/app/widgets/UnitInput';
import UnitInput from '@core/app/widgets/UnitInput';

import styles from './Input.module.scss';

interface Props {
  /** id(s) of the elements that describe the input, e.g. a warning under it */
  ariaDescribedBy?: string;
  ariaLabel?: string;
  disabled?: boolean;
  hasMultiValue?: boolean;
  id?: string;
  isInch?: boolean;
  max?: number;
  min?: number;
  onChange: (value: number) => void;
  /** called when the user types or pastes into the field */
  onEdit?: () => void;
  onOutOfRange?: UnitInputProps['onOutOfRange'];
  outOfRange?: UnitInputProps['outOfRange'];
  precision?: number;
  step?: number;
  theme?: ThemeConfig;
  unit?: string;
  value: number;
}

// TODO: replace unit input in config panel with this
export const Input = ({
  ariaDescribedBy,
  ariaLabel,
  disabled,
  hasMultiValue,
  id,
  isInch,
  max,
  min,
  onChange,
  onEdit,
  onOutOfRange,
  outOfRange,
  precision,
  step,
  theme = configPanelInputTheme,
  unit,
  value,
}: Props) => {
  const unitId = useId();

  if (isInch === undefined) isInch = unit?.includes('in');

  // the unit is announced as a description of the number, after any warning under the field
  const describedBy = [unit ? unitId : undefined, ariaDescribedBy].filter(Boolean).join(' ') || undefined;

  return (
    <UnitInput
      aria-describedby={describedBy}
      aria-label={ariaLabel}
      containerClassName={styles.input}
      controls={false}
      disabled={disabled}
      displayMultiValue={hasMultiValue}
      id={id}
      isInch={isInch}
      max={max}
      min={min}
      onChange={(val) => {
        if (val !== null) onChange(val);
      }}
      onInput={onEdit}
      onOutOfRange={onOutOfRange}
      outOfRange={outOfRange}
      precision={precision}
      step={step}
      theme={theme}
      underline
      unit={unit}
      unitClassName={styles.unit}
      unitId={unitId}
      value={value}
    />
  );
};

export default Input;
