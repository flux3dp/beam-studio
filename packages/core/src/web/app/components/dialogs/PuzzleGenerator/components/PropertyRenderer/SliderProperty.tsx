import React from 'react';

import { UndoOutlined } from '@ant-design/icons';
import { Slider } from 'antd';

import { useStorageStore } from '@core/app/stores/storageStore';
import UnitInput from '@core/app/widgets/UnitInput';
import useI18n from '@core/helpers/useI18n';

import type { NumberPropertyDef } from '../../types';

import styles from './PropertyRenderer.module.scss';

import type { BasePropertyProps } from './index';

const SliderProperty = ({ getValue, property, setValue }: BasePropertyProps<NumberPropertyDef>): React.JSX.Element => {
  const { generators: tGenerators, puzzle_generator: t } = useI18n();
  const isInch = useStorageStore((s) => s.isInch);
  const value = (getValue(property.key) as number) ?? property.default;

  const isMmProperty = property.unit === 'mm';
  const step = property.step ?? 1;
  const inchStep = isMmProperty && isInch ? 0.254 : step;
  const precision = isMmProperty ? (isInch ? 4 : 2) : Math.max(0, Math.ceil(-Math.log10(step)));
  let displayUnit = property.unit;

  if (isMmProperty) {
    displayUnit = isInch ? 'in' : 'mm';
  }

  const isModified = value !== property.default;

  const handleReset = () => setValue(property.key, property.default);

  return (
    <div className={styles['slider-property']}>
      <div className={styles['slider-header']}>
        <div className={styles['property-label']}>{t[property.labelKey]}</div>
        <div className={styles['slider-input-group']}>
          {isModified && (
            <button
              className={styles['reset-button']}
              onClick={handleReset}
              title={tGenerators.general.reset_to_default}
              type="button"
            >
              <UndoOutlined />
            </button>
          )}
          <UnitInput
            addonAfter={displayUnit}
            className={styles['number-input']}
            isInch={isMmProperty ? isInch : undefined}
            max={property.max}
            min={property.min}
            onChange={(val) => {
              if (val == null) return;

              const isCount = property.key === 'columns' || property.key === 'rows';

              setValue(property.key, isCount ? Math.round(val) : val);
            }}
            precision={precision}
            step={inchStep}
            value={value}
          />
        </div>
      </div>
      <Slider
        className={styles.slider}
        max={property.max}
        min={property.min}
        onChange={(val) => setValue(property.key, val)}
        step={step}
        tooltip={{ open: false }}
        value={value}
      />
    </div>
  );
};

export default SliderProperty;
