import React, { useId } from 'react';

import type { NumberField } from '../../types';

import styles from './ConstructionPicker.module.scss';

interface ConstructionPickerProps {
  disabled: boolean;
  field: NumberField;
  locale: number;
  onChange: (value: string) => void;
  value: string;
}

export default function ConstructionPicker({ disabled, field, locale, onChange, value }: ConstructionPickerProps) {
  const name = useId();

  return (
    <div aria-labelledby={name} data-construction="" role="radiogroup">
      <div className={styles.heading} id={name}>
        {field.label[locale]}
      </div>
      <div className={styles.options}>
        {field.choices?.map((choice, index) => (
          <label className={styles.option} key={index}>
            <input
              checked={value === String(index)}
              disabled={disabled}
              name={name}
              onChange={(e) => onChange(e.target.value)}
              type="radio"
              value={index}
            />
            <svg
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.6"
              viewBox="0 0 24 24"
            >
              {index === 0 ? (
                <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9M3 16.5l5-2.5M21 16.5 16 14" />
              ) : (
                <path d="m3 7 9-4.5L21 7l-9 4.5zM3 12l9 4.5 9-4.5M3 17l9 4.5 9-4.5" />
              )}
            </svg>
            {choice[locale]}
          </label>
        ))}
      </div>
    </div>
  );
}
