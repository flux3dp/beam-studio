import React from 'react';

import useI18n from '@core/helpers/useI18n';

import styles from './Fields.module.scss';

interface SizePresetsProps {
  height?: string;
  onChange: (width: string, height: string) => void;
  options: Array<[number, number?]>;
  width: string;
}

const toNumber = (input: string) => Number(input.replace(',', '.'));

export default function SizePresets({ height, onChange, options, width }: SizePresetsProps) {
  const { generators } = useI18n();

  return (
    <div aria-label={generators.general.size} className={styles.presets} role="group">
      {options.map(([w, h]) => (
        <button
          aria-pressed={toNumber(width) === w && (h === undefined || (height !== undefined && toNumber(height) === h))}
          key={w}
          onClick={() => onChange(String(w), String(h ?? w))}
          type="button"
        >
          {h ? `${w} × ${h}` : w} mm
        </button>
      ))}
    </div>
  );
}
