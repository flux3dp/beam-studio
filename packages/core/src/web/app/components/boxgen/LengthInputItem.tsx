import React, { useCallback, useRef, useState } from 'react';

import { Form, InputNumber } from 'antd';
import type { InputNumberProps } from 'antd';
import { sprintf } from 'sprintf-js';

import { formatBound } from '@core/helpers/formatRange';
import useI18n from '@core/helpers/useI18n';

import styles from './Controller.module.scss';
import type { LengthUnit } from './useBoxgenWorkarea';

const LengthInputItem = ({
  className,
  hidden,
  label,
  lengthUnit,
  max,
  min = 0,
  name,
  onCommit,
  onFocus,
  size,
  step = 1,
  tooltip,
}: {
  className?: string;
  hidden?: boolean;
  label: string;
  lengthUnit: LengthUnit;
  max?: number;
  min?: number;
  name: string;
  onCommit?: () => void;
  onFocus?: () => void;
  size?: InputNumberProps['size'];
  step?: number;
  tooltip?: string;
}) => {
  const { unit_input: tUnitInput } = useI18n();
  const { decimal, unit, unitRatio } = lengthUnit;
  // the number last typed, in mm: InputNumber pulls an out-of-range value back into range on blur without a word
  const typed = useRef<null | number>(null);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  // Both keep their identity between renders: InputNumber puts the committed value back in the field
  // whenever it is handed a new formatter, which wiped what was being typed as soon as a render came
  // in the middle of it (the note below clearing, or the first digit reaching the store)
  const formatter = useCallback<NonNullable<InputNumberProps<number>['formatter']>>(
    (value, { input, userTyping }) => (userTyping ? input : (Number(value) / unitRatio).toFixed(decimal)),
    [decimal, unitRatio],
  );
  const parser = useCallback((text?: string) => Number(text) * unitRatio, [unitRatio]);

  const explainClamp = () => {
    onCommit?.();

    const value = typed.current;

    typed.current = null;

    if (value === null || Number.isNaN(value)) return;

    // the note sits under one of three narrow fields: the number and its unit stay on one line
    const format = (limit: number) =>
      formatBound(limit, { decimal, isInch: unit === 'inch', unit }).replace(' ', '\u00A0');

    if (max !== undefined && value > max) {
      setNotice(sprintf(tUnitInput.adjusted_to_maximum, { value: format(max) }));
    } else if (value < min) {
      setNotice(sprintf(tUnitInput.adjusted_to_minimum, { value: format(min) }));
    }
  };

  return (
    <Form.Item
      className={className}
      help={notice}
      hidden={hidden}
      label={label}
      name={name}
      tooltip={tooltip}
      validateStatus={notice ? 'warning' : undefined}
    >
      <InputNumber<number>
        addonAfter={unit}
        className={className ? undefined : styles['number-input']}
        formatter={formatter}
        max={max}
        min={min}
        onBlur={explainClamp}
        onFocus={onFocus}
        onInput={(text) => {
          setNotice(undefined);
          typed.current = text.trim() === '' ? null : Number(text) * unitRatio;
        }}
        onPressEnter={explainClamp}
        parser={parser}
        size={size}
        step={step * unitRatio}
        type="number"
      />
    </Form.Item>
  );
};

export default LengthInputItem;
