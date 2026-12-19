import React, { useId, useRef } from 'react';

import { CheckCircleFilled, UndoOutlined } from '@ant-design/icons';

import type { NumberField, Project } from '../types';

import styles from './StylePicker.module.scss';

const compactLabels = new Map([
  ['Dutch canal house', 'Canal house'],
  ['Mediterranean arcade', 'Arched villa'],
]);

// Keep architectural terms together when a narrow card needs two lines.
const phraseBreaks = new Map([
  ['地中海拱廊宅', 3],
  ['月洞門樓閣', 3],
  ['現代主義別墅', 4],
  ['美式莊園別墅', 2],
  ['美式郊區房', 2],
  ['荷蘭運河屋', 2],
]);

interface StylePickerProps {
  disabled: boolean;
  field: NumberField;
  layered?: boolean;
  locale: number;
  onChange: (value: string) => void;
  onRestoreSizes?: () => void;
  project: Project;
  value: string;
}

export default function StylePicker({
  disabled,
  field,
  layered,
  locale,
  onChange,
  onRestoreSizes,
  project,
  value,
}: StylePickerProps) {
  const name = useId();
  const selected = useRef<HTMLInputElement>(null);
  const sides = project.fields.find((item) => item.key === 'sides');

  const vehicles = project.id === 'G55';
  const architecture = project.id === 'G56';

  // Each row has four choices. Keep native left/right navigation.
  const moveRow = (event: React.KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;

    const radios = event.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLInputElement>('input');

    if (!radios || ![8, 12].includes(radios.length)) return;

    event.preventDefault();

    const target = radios[(index + (event.key === 'ArrowDown' ? 4 : -4) + radios.length) % radios.length];

    target.focus();
    target.click();
  };

  return (
    <div className={architecture ? styles.architecture : vehicles ? styles.vehicles : undefined} data-style-picker="">
      <div className={styles.heading}>
        <div id={name}>{field.label[locale]}</div>
        {onRestoreSizes ? (
          <button
            className={styles.restore}
            disabled={disabled}
            onClick={() => {
              onRestoreSizes();
              selected.current?.focus();
            }}
            type="button"
          >
            <UndoOutlined aria-hidden />
            {locale ? '還原此款建議尺寸' : 'Restore style sizes'}
          </button>
        ) : (
          project.styleSizes && <span id={`${name}-hint`}>{locale ? '建議比例隨風格變更' : 'Sizes follow style'}</span>
        )}
        {sides && (
          <span>
            {locale
              ? `多邊形與角錐可選 ${sides.min}–${sides.max} 邊`
              : `Polygon & pyramid · ${sides.min}–${sides.max} sides`}
          </span>
        )}
      </div>
      <div
        aria-describedby={project.styleSizes && !onRestoreSizes ? `${name}-hint` : undefined}
        aria-labelledby={name}
        className={styles.options}
        role="radiogroup"
      >
        {field.choices?.map((choice, index) => {
          const label = choice[locale];
          const split = architecture && phraseBreaks.get(label);
          const caption = architecture ? compactLabels.get(label) : undefined;

          return (
            <label className={styles.option} key={index} title={caption ? label : undefined}>
              <input
                aria-label={caption ? `${caption} · ${label}` : undefined}
                checked={String(index) === value}
                disabled={disabled}
                name={name}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={(event) => moveRow(event, index)}
                ref={String(index) === value ? selected : undefined}
                type="radio"
                value={index}
              />
              <img
                alt=""
                className={project.id === 'G53' || vehicles ? styles.wide : undefined}
                draggable={false}
                src={`core-img/generators/samples/${project.id}${layered ? '-layered' : ''}${index ? `-${index}` : ''}.webp`}
              />
              <span>
                {split ? (
                  <>
                    {label.slice(0, split)}
                    <wbr />
                    {label.slice(split)}
                  </>
                ) : (
                  (caption ?? label)
                )}
              </span>
              {String(index) === value && <CheckCircleFilled aria-hidden className={styles.check} />}
            </label>
          );
        })}
      </div>
    </div>
  );
}
