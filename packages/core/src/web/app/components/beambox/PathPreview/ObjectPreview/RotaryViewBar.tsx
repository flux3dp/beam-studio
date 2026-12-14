import React from 'react';

import { Switch } from 'antd';

import en from '@core/app/lang/en';
import useI18n from '@core/helpers/useI18n';

import styles from './ObjectPreview.module.scss';

export interface RotaryView {
  showChuck: boolean;
  spinning: boolean;
  standing: boolean;
}

interface Props {
  chuck: boolean;
  onChange: (view: RotaryView) => void;
  view: RotaryView;
}

export default function RotaryViewBar({ chuck, onChange, view }: Props) {
  const { rotary_object: t = en.rotary_object! } = useI18n();

  return (
    <div aria-label={t.view_controls} className={styles.viewBar} role="group">
      {[false, true].map((standing) => (
        <button
          aria-pressed={standing === view.standing}
          id={standing ? 'preview-rotary-display' : 'preview-rotary-machining'}
          key={String(standing)}
          onClick={() => {
            if (standing !== view.standing) onChange({ ...view, showChuck: !standing, standing });
          }}
          type="button"
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="26"
            stroke="currentColor"
            strokeWidth="1.6"
            viewBox="0 0 32 32"
            width="26"
          >
            <g transform={standing ? 'rotate(90 16 16)' : undefined}>
              <ellipse cx="7" cy="16" rx="4" ry="8" />
              <path d="M7 8h18a4 8 0 0 1 0 16H7" />
            </g>
            {standing ? <path d="M6 30h20" /> : <path d="M0 16h7m22 0h3" />}
          </svg>
          {standing ? t.display_view : t.machining_view}
        </button>
      ))}
      {chuck && (
        <>
          <label htmlFor="preview-rotary-chuck">{t.show_chuck}</label>
          <Switch
            aria-label={t.show_chuck}
            checked={view.showChuck}
            id="preview-rotary-chuck"
            onChange={(showChuck) => onChange({ ...view, showChuck })}
            size="small"
          />
        </>
      )}
      <label htmlFor="preview-rotary-spin">{t.auto_spin}</label>
      <Switch
        aria-label={t.auto_spin}
        checked={view.spinning}
        id="preview-rotary-spin"
        onChange={(spinning) => onChange({ ...view, spinning })}
        size="small"
      />
    </div>
  );
}
