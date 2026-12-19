import React from 'react';

import { EyeOutlined, PartitionOutlined } from '@ant-design/icons';

import useI18n from '@core/helpers/useI18n';

import styles from './PreviewModes.module.scss';

interface PreviewModesProps<T extends string> {
  onChange: (value: T) => void;
  options: Array<{ icon?: React.ReactNode; label: string; value: T }>;
  value: T;
}

export default function PreviewModes<T extends string>({ onChange, options, value }: PreviewModesProps<T>) {
  const { global } = useI18n();

  return (
    <div aria-label={global.preview} className={styles.modes} role="group">
      <div className={styles.track}>
        {options.map((option) => (
          <button
            aria-pressed={value === option.value}
            key={option.value}
            onClick={() => onChange(option.value)}
            type="button"
          >
            {option.icon && (
              <span aria-hidden className={styles.icon}>
                {option.icon}
              </span>
            )}
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

type DesignMode = 'design' | 'exploded';

interface DesignModesProps extends Omit<PreviewModesProps<DesignMode>, 'options'> {
  extra?: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void };
}

export function DesignModes({ extra, onChange, value }: DesignModesProps) {
  const {
    generators: { general },
  } = useI18n();

  return (
    <PreviewModes<'product' | DesignMode>
      onChange={(mode) => (mode === 'product' ? extra?.onClick() : onChange(mode))}
      options={[
        { icon: <EyeOutlined />, label: general.design_preview, value: 'design' },
        ...(extra ? [{ icon: extra.icon, label: extra.label, value: 'product' as const }] : []),
        { icon: <PartitionOutlined />, label: general.exploded_view, value: 'exploded' },
      ]}
      value={extra?.active ? 'product' : value}
    />
  );
}
