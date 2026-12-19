import React, { useId, useLayoutEffect, useRef } from 'react';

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

  const sampleRef = useRef<HTMLSpanElement>(null);
  // Measure the widest legal formatted number, including a sign and all decimal places.
  const bounds = [min, max].filter((bound): bound is number => bound !== undefined && Number.isFinite(bound));
  const samples = bounds.map((bound) => (bound / (isInch ? 25.4 : 1)).toFixed(precision ?? 4));

  useLayoutEffect(() => {
    const sample = sampleRef.current;
    const group = sample?.closest<HTMLElement>('[data-field-group], .ant-modal-body') ?? sample?.parentElement;

    if (!sample || !group) return;

    // every field of the group is as wide as the widest number plus the widest unit any of them
    // can hold, so their underlines line up; each number still ends right before its own unit,
    // and the unit at the field's right edge
    const measure = (exclude?: Element) => {
      let numberWidth = 40;
      let unitWidth = 0;

      for (const entry of group.querySelectorAll(`.${styles.sample}`)) {
        if (entry === exclude) continue;

        numberWidth = Math.max(numberWidth, entry.firstElementChild!.getBoundingClientRect().width);
        unitWidth = Math.max(unitWidth, entry.lastElementChild!.getBoundingClientRect().width);
      }
      group.style.setProperty('--number-slot', `${Math.ceil(numberWidth)}px`);
      group.style.setProperty('--unit-slot', `${Math.ceil(unitWidth)}px`);
    };

    measure();

    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : undefined;

    observer?.observe(sample.firstElementChild!);
    observer?.observe(sample.lastElementChild!);

    return () => {
      observer?.disconnect();
      measure(sample);
    };
  }, []);

  // the unit is announced as a description of the number, after any warning under the field
  const describedBy = [unit ? unitId : undefined, ariaDescribedBy].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      <span aria-hidden className={styles.sample} ref={sampleRef}>
        <span>
          {samples.map((bound, index) => (
            <span key={index}>{bound}</span>
          ))}
        </span>
        <span>{unit}</span>
      </span>
      <UnitInput
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        cancelOnEscape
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
    </div>
  );
};

export default Input;
