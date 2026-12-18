import React from 'react';

import SupportCode from '@core/app/components/SupportCode';
import { models, type SupportEvent } from '@core/helpers/error/supportEvent';

import styles from './styles.module.scss';

interface IncidentHeaderProps {
  children: React.ReactNode;
  code: number;
  model: NonNullable<SupportEvent['model']>;
  title?: string;
}

export function IncidentHeader({ children, code, model, title }: IncidentHeaderProps) {
  return (
    <div className={styles.identity}>
      <div className={styles.incident}>
        <SupportCode code={code} title={title} />
        {children}
      </div>
      <span className={styles.modelTag}>{models[model]}</span>
    </div>
  );
}
