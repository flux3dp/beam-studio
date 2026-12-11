import React from 'react';

import { sprintf } from 'sprintf-js';

import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';

import styles from '../FirstProjectGuide.module.scss';
import { useFirstProjectGuideStore } from '../store';
import { getApprovedPack } from '../utils/packs';

/**
 * Reading a machine whose model can make the example: why this is the reading edition and how to
 * get the physical one (a phone never makes it; elsewhere the machine has to be selected and live)
 */
const MakeHint = (): React.ReactNode => {
  const { first_project_guide: t } = useI18n();
  const isMobile = useIsMobile();
  const machine = useFirstProjectGuideStore((state) => state.machine);
  const mode = useFirstProjectGuideStore((state) => state.mode);

  if (mode !== 'reading' || !machine || !getApprovedPack(machine.model)) return null;

  return (
    <p className={styles.hint}>{isMobile ? t.phone_reading : sprintf(t.live_required, { machine: machine.name })}</p>
  );
};

export default MakeHint;
