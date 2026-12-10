import React, { useEffect, useRef, useState } from 'react';

import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import type { AppearanceChoice } from '@core/helpers/appearance/constants';
import { APPEARANCE_STORAGE_KEY } from '@core/helpers/appearance/constants';
import { readAppearanceChoice } from '@core/helpers/appearance/resolveAppearance';
import useI18n from '@core/helpers/useI18n';

import { SettingSelect, useSettingStore } from '../shared';
import styles from '../shared/styles/shared.module.scss';

import { getAppearanceDescription } from './appearanceDescription';

/** Preferences → General → Appearance. Staged like every other setting: the app changes on Apply. */
const AppearanceSetting = (): React.JSX.Element => {
  const t = useI18n().appearance;
  const { getConfig, setConfig } = useSettingStore();
  const saved = useAppearanceStore((state) => state.choice);
  const systemPrefersDark = useAppearanceStore((state) => state.systemPrefersDark);
  const staged = readAppearanceChoice(getConfig(APPEARANCE_STORAGE_KEY));
  const description = getAppearanceDescription({ saved, staged, systemPrefersDark, t });

  // A changed description is announced politely while Preferences is open, e.g. when the OS switches with the
  // list expanded; the first one is not, the field's own description already reads it.
  const [announcement, setAnnouncement] = useState('');
  const lastDescription = useRef(description);

  useEffect(() => {
    if (lastDescription.current === description) return;

    lastDescription.current = description;
    setAnnouncement(description);
  }, [description]);

  return (
    <>
      <SettingSelect
        description={description}
        id="select-appearance"
        label={t.label}
        onChange={(value: AppearanceChoice) => setConfig(APPEARANCE_STORAGE_KEY, value)}
        options={[
          { label: t.system, value: 'system' },
          { label: t.light, value: 'light' },
          { label: t.dark, value: 'dark' },
        ]}
        value={staged}
      />
      <span aria-live="polite" className={styles['visually-hidden']}>
        {announcement}
      </span>
    </>
  );
};

export default AppearanceSetting;
