import React from 'react';

import { Input } from 'antd';

import workareaManager from '@core/app/svgedit/workarea';
import useI18n from '@core/helpers/useI18n';

import styles from '../SvgNestButtons.module.scss';

import { type Dimensions, parseDimension } from './stock';

interface SizeFieldsProps {
  disabled: boolean;
  onChange: (dimensions: Dimensions) => void;
  value: Dimensions;
}

export default function SizeFields({ disabled, onChange, value }: SizeFieldsProps) {
  const { global } = useI18n();
  const { maxX, maxY, minX, minY } = workareaManager.boundary;
  const limits = { height: maxY - minY, width: maxX - minX };

  return (
    <div className={styles.dimensions}>
      {(['width', 'height'] as const).map((key) => {
        const length = parseDimension(value[key], value.inch);
        const invalid = !(length > 0 && length <= limits[key]);

        return (
          <div key={key}>
            <label htmlFor={'svg-nest-' + key}>{global[key]}</label>
            <Input
              aria-describedby="svg-nest-stock-hint"
              aria-invalid={invalid}
              disabled={disabled}
              id={'svg-nest-' + key}
              inputMode="decimal"
              onChange={({ target }) => onChange({ ...value, [key]: target.value })}
              onFocus={(event) => event.target.select()}
              status={invalid ? 'error' : undefined}
              suffix={value.inch ? 'in' : 'mm'}
              value={value[key]}
            />
          </div>
        );
      })}
    </div>
  );
}
