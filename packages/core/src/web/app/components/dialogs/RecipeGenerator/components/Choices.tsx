import React from 'react';

import classNames from 'classnames';

import Field from './Field';
import styles from './Fields.module.scss';

interface ChoicesProps<T extends string> {
  hint?: string;
  id: string;
  label: string;
  onChange: (choice: T) => void;
  options: Array<{ icon: React.ReactNode; label: string; value: T }>;
  value: T | undefined;
}

/** Native radio groups keep one Tab stop and support arrow keys on the entire tile. */
export default function Choices<T extends string>({ hint, id, label, onChange, options, value }: ChoicesProps<T>) {
  return (
    <Field group hint={hint} id={id} label={label}>
      {(control) => (
        <div
          className={classNames(styles.options, {
            [styles.gallery]: options.length > 2,
            [styles.wideLabels]: options.length === 6 && options.some(({ label }) => label.length > 7),
          })}
          role="radiogroup"
          {...control}
        >
          {options.map((option) => (
            <label className={styles.choice} key={option.value}>
              <input
                checked={option.value === value}
                name={id}
                onChange={() => onChange(option.value)}
                type="radio"
                value={option.value}
              />
              <span aria-hidden className={styles.icon}>
                {option.icon}
              </span>
              {option.label}
            </label>
          ))}
        </div>
      )}
    </Field>
  );
}
