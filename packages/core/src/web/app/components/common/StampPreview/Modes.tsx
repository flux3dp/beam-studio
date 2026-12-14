import React from 'react';

import { CameraOutlined, CodeSandboxOutlined, EditOutlined } from '@ant-design/icons';

import StampIcon from '@core/app/icons/action-panel/stamp.svg';
import useI18n from '@core/helpers/useI18n';

import styles from './StampPreview.module.scss';

export type Mode = '3d' | 'design' | 'imprint' | 'photo';

interface ModesProps {
  disabled?: boolean;
  editLabel?: string;
  imprintLabel?: string;
  mode: Mode;
  onChange: (value: Mode) => void;
}

export default function Modes({ disabled, editLabel, imprintLabel, mode, onChange }: ModesProps) {
  const {
    global,
    support: { stamp },
  } = useI18n();
  const modes = [
    { icon: <EditOutlined />, id: 'design', label: editLabel ?? stamp.design },
    { icon: <CodeSandboxOutlined />, id: '3d', label: '3D' },
    { icon: <CameraOutlined />, id: 'photo', label: stamp.photo },
    { icon: <StampIcon />, id: 'imprint', label: imprintLabel ?? stamp.imprint },
  ] as const;

  return (
    <div aria-label={global.preview} className={styles.modes} role="group">
      {modes.map(({ icon, id, label }) => (
        <button
          aria-pressed={id === mode}
          data-mode={id === 'design' && editLabel ? 'edit' : id}
          disabled={disabled && (id === '3d' || id === 'imprint')}
          key={id}
          onClick={() => onChange(id)}
          type="button"
        >
          <span aria-hidden>{icon}</span>
          {label}
        </button>
      ))}
    </div>
  );
}
