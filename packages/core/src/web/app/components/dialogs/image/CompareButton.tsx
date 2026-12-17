import React, { useEffect } from 'react';

import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';

interface CompareButtonProps {
  onChange: (showOriginal: boolean) => void;
  pressed: boolean;
}

export default function CompareButton({ onChange, pressed }: CompareButtonProps) {
  const { compare } = useI18n().beambox.photo_edit_panel;

  useEffect(() => {
    if (!pressed) return;

    // A key or pointer released in another window never reaches this button.
    const release = () => onChange(false);

    window.addEventListener('blur', release);

    return () => window.removeEventListener('blur', release);
  }, [onChange, pressed]);

  return (
    <Button
      aria-pressed={pressed}
      className={styles.compareButton}
      onBlur={() => pressed && onChange(false)}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;

        event.preventDefault();
        event.stopPropagation();

        if (!event.repeat) onChange(true);
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') onChange(false);
      }}
      onPointerCancel={() => onChange(false)}
      onPointerDown={(event) => {
        // Touch normally captures the pointer and suppresses pointerleave when it slides off.
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }

        onChange(true);
      }}
      onPointerLeave={() => onChange(false)}
      onPointerUp={() => onChange(false)}
      type="default"
    >
      {compare}
    </Button>
  );
}
