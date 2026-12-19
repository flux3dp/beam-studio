import React from 'react';

import useI18n from '@core/helpers/useI18n';

import type { GeneratorId } from './GeneratorArtwork';
import GeneratorArtwork from './GeneratorArtwork';
import styles from './GeneratorTitle.module.scss';

interface GeneratorTitleProps {
  id: GeneratorId;
}

export default function GeneratorTitle({ id }: GeneratorTitleProps) {
  const { generators } = useI18n();
  const key = id === 'material-test' ? 'material_test' : id === 'gradient-calibration' ? 'gradient_calibration' : id;

  return (
    <span className={styles.title}>
      <span aria-hidden className={styles.artwork}>
        <GeneratorArtwork id={id} />
      </span>
      <span className={styles.copy}>
        <span>{generators[`${key}_generator`]}</span>
        <span className={styles.hint}>{generators.descriptions[key]}</span>
      </span>
    </span>
  );
}
