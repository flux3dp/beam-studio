import React from 'react';

import { UndoOutlined } from '@ant-design/icons';
import { Slider } from 'antd';
import type { SliderProps } from 'antd/es/slider';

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
  const useInches = isMmProperty && isInch;
  const inchStep = useInches ? 0.254 : step;
  // Slider steps start at min. Align the inch grid to hundredths, while
  // retaining the exact metric endpoints for the first and last positions.
  const sliderMin = useInches ? Math.floor(property.min / inchStep) / 100 : property.min;
  const sliderMax = useInches ? Math.ceil(property.max / inchStep) / 100 : property.max;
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
            addonAfter={property.key === 'tabSize' ? `/ ${property.max}` : displayUnit}
            aria-label={t[property.labelKey]}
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
        {...({ ariaLabelForHandle: t[property.labelKey] } satisfies Pick<SliderProps, 'ariaLabelForHandle'>)}
        className={styles.slider}
        max={sliderMax}
        min={sliderMin}
        onChange={(val) => {
          const next = useInches ? Number((val * 25.4).toFixed(4)) : val;

          setValue(property.key, Math.min(property.max, Math.max(property.min, next)));
        }}
        step={useInches ? 0.01 : step}
        tooltip={{ open: false }}
        value={useInches ? value / 25.4 : value}
      />
    </div>
  );
};

export default SliderProperty;
