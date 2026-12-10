import React, { useCallback, useId, useMemo } from 'react';

import type { UnitInputProps } from '@core/app/widgets/UnitInput';
import UnitInput from '@core/app/widgets/UnitInput';
import type ConfigOption from '@core/interfaces/ConfigOption';
import type { OneOf } from '@core/interfaces/utils';

import styles from './ConfigValueDisplay.module.scss';
import Input from './Input';

type Props = OneOf<{ max: number; min: number }, { options: ConfigOption[] }> & {
  /** id(s) of the elements that describe the input, e.g. a warning under it */
  ariaDescribedBy?: string;
  /** Accessible name for the number input, normally the block's visible title */
  ariaLabel?: string;
  decimal?: number;
  hasMultiValue?: boolean;
  inputId?: string;
  isInch?: boolean;
  onChange: (value: number) => void;
  /** called when the user types or pastes into the field */
  onEdit?: () => void;
  /** opt-in feedback for typed values outside [min, max], see UnitInput */
  onOutOfRange?: UnitInputProps['onOutOfRange'];
  outOfRange?: UnitInputProps['outOfRange'];
  step?: number;
  type?: 'default' | 'modal' | 'panel-item';
  unit?: string;
  value: number;
};

const ConfigValueDisplay = ({
  ariaDescribedBy,
  ariaLabel,
  decimal = 0,
  hasMultiValue = false,
  inputId,
  isInch,
  max,
  min,
  onChange,
  onEdit,
  onOutOfRange,
  options,
  outOfRange,
  step = 1,
  type = 'default',
  unit,
  value,
}: Props): React.JSX.Element => {
  const unitId = useId();
  const selectedOption = useMemo(() => options?.find((opt) => opt.value === value), [options, value]);

  const handleChange = useCallback(
    (val: null | number) => {
      if (val !== null) onChange(val);
    },
    [onChange],
  );

  if (selectedOption) {
    return <span className={styles.value}>{hasMultiValue ? '-' : selectedOption.label || selectedOption.value}</span>;
  }

  if (isInch === undefined) isInch = unit?.includes('in');

  if (type === 'panel-item') {
    return (
      <UnitInput
        aria-describedby={[unit ? unitId : undefined, ariaDescribedBy].filter(Boolean).join(' ') || undefined}
        aria-label={ariaLabel}
        className={styles.input}
        containerClassName={styles['panel-item']}
        controls={false}
        isInch={isInch}
        max={max}
        min={min}
        onChange={handleChange}
        onInput={onEdit}
        onOutOfRange={onOutOfRange}
        outOfRange={outOfRange}
        precision={decimal}
        step={step}
        suffix={unit && <span id={unitId}>{unit}</span>}
        theme={{ token: { borderRadius: 100 } }}
        type="number"
        value={value}
      />
    );
  }

  return (
    <Input
      ariaDescribedBy={ariaDescribedBy}
      ariaLabel={ariaLabel}
      disabled={Boolean(options)}
      hasMultiValue={hasMultiValue}
      id={inputId}
      isInch={isInch}
      max={max}
      min={min}
      onChange={handleChange}
      onEdit={onEdit}
      onOutOfRange={onOutOfRange}
      outOfRange={outOfRange}
      precision={decimal}
      step={step}
      unit={unit}
      value={value}
    />
  );
};

export default ConfigValueDisplay;
