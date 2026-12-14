import React from 'react';

import { Cascader } from 'antd';

import en from '@core/app/lang/en';
import type { Ring } from '@core/app/svgedit/rotary/ring';
import { ringSize, ringSizes, type RingSystem } from '@core/app/svgedit/rotary/ringSizes';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';

interface Props {
  id: string;
  isInch: boolean;
  onChange: (patch: Partial<Ring>) => void;
  ring: Ring;
}

export default function RingSize({ id, isInch, onChange, ring }: Props) {
  const { rotary_object: t = en.rotary_object! } = useI18n();
  const options = (Object.keys(ringSizes) as RingSystem[]).map((key) => ({
    children: ringSizes[key].map(({ diameter, size }) => ({
      label: size + ' · Ø ' + (isInch ? (diameter / 25.4).toFixed(4) + ' in' : diameter.toFixed(2) + ' mm'),
      value: size,
    })),
    label: t.ring_systems[key],
    value: key,
  }));

  return (
    <div className={styles.sizes} data-testid="rotary-ring-size">
      <label htmlFor={id}>{t.ring_size}</label>
      <Cascader
        allowClear={false}
        displayRender={(labels) => labels.join(' / ')}
        id={id}
        onChange={(values) => {
          const preset = values.join(':');
          const entry = ringSize(preset);

          onChange(entry ? { innerDiameter: entry.diameter, preset } : { preset: null });
        }}
        options={[...options, { label: t.ring_custom, value: 'custom' }]}
        placement="bottomRight"
        popupClassName={styles.sizeMenu}
        value={ring.preset?.split(':') ?? ['custom']}
      />
    </div>
  );
}
