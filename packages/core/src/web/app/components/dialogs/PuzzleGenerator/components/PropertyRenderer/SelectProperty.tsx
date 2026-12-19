import React from 'react';

import Select from '@core/app/widgets/AntdSelect';
import useI18n from '@core/helpers/useI18n';

import { getOrientationSample } from '../../geometry/puzzleGenerator';
import type { SelectPropertyDef } from '../../types';

import styles from './PropertyRenderer.module.scss';

import type { BasePropertyProps } from './index';

const patterns = ([1, 2, 3, 4] as const).map((id) => ({ id, path: getOrientationSample(id) }));

const SelectProperty = ({ getValue, property, setValue }: BasePropertyProps<SelectPropertyDef>): React.JSX.Element => {
  const { puzzle_generator: t } = useI18n();
  const value = (getValue(property.key) as number | string) ?? property.default;

  if (property.key === 'orientation') {
    return (
      <div className={styles['property-row']}>
        <div className={styles['property-label']}>{t[property.labelKey]}</div>
        <div aria-label={t[property.labelKey]} className={styles.patterns} role="group">
          {patterns.map(({ id, path }) => {
            const option = property.options.find((opt) => opt.value === id);

            if (!option) return null;

            return (
              <button aria-pressed={value === id} key={id} onClick={() => setValue(property.key, id)} type="button">
                <svg
                  aria-hidden
                  fill="none"
                  height="44"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  viewBox="-2 -2 44 44"
                  width="44"
                >
                  <rect height="40" rx="3" width="40" />
                  <path d={path} />
                </svg>
                {t[option.labelKey]}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={styles['select-row']}>
      <div className={styles['property-label']}>{t[property.labelKey]}</div>
      <Select
        aria-label={t[property.labelKey]}
        onChange={(val) => setValue(property.key, val)}
        onKeyDown={(e) => e.stopPropagation()}
        value={value}
      >
        {property.options.map((opt) => (
          <Select.Option key={opt.value} value={opt.value}>
            {t[opt.labelKey]}
          </Select.Option>
        ))}
      </Select>
    </div>
  );
};

export default SelectProperty;
