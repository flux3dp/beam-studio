import React, { useId } from 'react';

import { CheckCircleFilled } from '@ant-design/icons';

import type { NumberField, Project } from '../types';

import styles from './StylePicker.module.scss';

interface StylePickerProps {
  disabled: boolean;
  field: NumberField;
  layered?: boolean;
  locale: number;
  onChange: (value: string) => void;
  project: Project;
  value: string;
}

export default function StylePicker({ disabled, field, layered, locale, onChange, project, value }: StylePickerProps) {
  const name = useId();
  const sides = project.fields.find((item) => item.key === 'sides');

  // The carton picker has two rows of four. Keep native left/right navigation.
  const moveRow = (event: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

    const radios = event.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLInputElement>('input');

    if (radios?.length !== 8) return;

    event.preventDefault();

    const target = radios[(index + 4) % radios.length];

    target.focus();
    target.click();
  };

  return (
    <div aria-labelledby={name} data-style-picker="" role="radiogroup">
      <div className={styles.heading} id={name}>
        {field.label[locale]}
        {sides && (
          <span>
            {locale
              ? `多邊形與角錐可選 ${sides.min}–${sides.max} 邊`
              : `Polygon & pyramid · ${sides.min}–${sides.max} sides`}
          </span>
        )}
      </div>
      <div className={styles.options}>
        {field.choices?.map((choice, index) => (
          <label className={styles.option} key={index}>
            <input
              checked={String(index) === value}
              disabled={disabled}
              name={name}
              onChange={(event) => onChange(event.target.value)}
              onKeyDown={(event) => moveRow(event, index)}
              type="radio"
              value={index}
            />
            <img
              alt=""
              className={project.id === 'G53' || project.id === 'G55' ? styles.wide : undefined}
              draggable={false}
              src={`core-img/generators/samples/${project.id}${layered ? '-layered' : ''}${index ? `-${index}` : ''}.webp`}
            />
            <span>{choice[locale]}</span>
            {String(index) === value && <CheckCircleFilled aria-hidden className={styles.check} />}
          </label>
        ))}
      </div>
    </div>
  );
}
