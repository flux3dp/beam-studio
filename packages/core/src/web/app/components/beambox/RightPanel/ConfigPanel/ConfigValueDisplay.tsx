import React, { useCallback, useId, useMemo, useRef } from 'react';

import { Select } from 'antd';

import type { UnitInputProps } from '@core/app/widgets/UnitInput';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';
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
  const lang = useI18n();
  const unitId = useId();
  const mixedId = useId();
  const selectRef = useRef<HTMLDivElement>(null);
  const selectedOption = useMemo(() => options?.find((opt) => opt.value === value), [options, value]);
  // while the layers disagree, the field is described as mixed
  const describedBy = [hasMultiValue ? mixedId : undefined, ariaDescribedBy].filter(Boolean).join(' ') || undefined;
  const mixedDesc = hasMultiValue ? (
    <span className={styles['visually-hidden']} id={mixedId}>
      {lang.beambox.right_panel.laser_panel.mixed_values_desc}
    </span>
  ) : null;

  const handleChange = useCallback(
    (val: null | number) => {
      if (val !== null) onChange(val);
    },
    [onChange],
  );

  const handleSelect = useCallback(
    (val: number) => {
      // the select goes away once the layers agree: hand focus to the slider of the same block
      const row = selectRef.current?.parentElement;
      const block = row?.hasAttribute('data-parameter-row') ? row.parentElement : row;
      const hadFocus = Boolean(selectRef.current?.contains(document.activeElement));

      onChange(val);

      if (hadFocus && block) {
        setTimeout(() => block.querySelector<HTMLElement>('[role="slider"]')?.focus());
      }
    },
    [onChange],
  );

  if (options && hasMultiValue) {
    return (
      <>
        <div className={styles['select-container']} ref={selectRef}>
          <Select
            aria-describedby={describedBy}
            aria-label={ariaLabel}
            className={styles.select}
            onChange={handleSelect}
            options={options.map((opt) => ({ label: opt.label ?? opt.value, value: opt.value }))}
            placeholder="-"
            popupMatchSelectWidth={false}
            size="small"
            value={null}
          />
        </div>
        {mixedDesc}
      </>
    );
  }

  if (selectedOption || (options && type !== 'panel-item')) {
    return <span className={styles.value}>{hasMultiValue ? '-' : (selectedOption?.label ?? value)}</span>;
  }

  if (isInch === undefined) isInch = unit?.includes('in');

  if (type === 'panel-item') {
    return (
      <>
        <UnitInput
          aria-describedby={[unit ? unitId : undefined, describedBy].filter(Boolean).join(' ') || undefined}
          aria-label={ariaLabel}
          cancelOnEscape
          className={styles.input}
          containerClassName={styles['panel-item']}
          controls={false}
          displayMultiValue={hasMultiValue}
          isInch={isInch}
          max={max}
          min={min}
          onChange={handleChange}
          onInput={onEdit}
          onOutOfRange={onOutOfRange}
          outOfRange={outOfRange}
          // a number input cannot show '-' as its value
          placeholder={hasMultiValue ? '-' : undefined}
          precision={decimal}
          step={step}
          suffix={unit && <span id={unitId}>{unit}</span>}
          theme={{ token: { borderRadius: 100 } }}
          type="number"
          value={value}
        />
        {mixedDesc}
      </>
    );
  }

  return (
    <>
      <Input
        ariaDescribedBy={describedBy}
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
      {mixedDesc}
    </>
  );
};

export default ConfigValueDisplay;
