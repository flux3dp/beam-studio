import React from 'react';

import { Button } from 'antd';

import useI18n from '@core/helpers/useI18n';

import type { ChecklistMachine } from '../useChecklistMachine';
import { machineLabel } from '../useChecklistMachine';

import styles from './TestEngravingSteps.module.scss';

interface TestEngravingStepsProps {
  machine: ChecklistMachine;
  onBack: () => void;
  onConfirm: () => void;
}

/**
 * The short reading panel behind "View steps", until an approved guide exists for this model.
 * Reading it records nothing; only "I made a test engraving" sets the row.
 *
 * Seam for the first project guide (docs/prd/first-project-guide.md): once its reading edition
 * ships, a "Read the first project guide" link belongs below these instructions, and for the pilot
 * model the row's "View steps" becomes "Make your first project". The guide records its result with
 * `completeTestEngraving` from `@core/helpers/machineChecklist/progress`.
 */
const TestEngravingSteps = ({ machine, onBack, onConfirm }: TestEngravingStepsProps): React.JSX.Element => {
  const t = useI18n().machine_checklist;

  return (
    <section aria-labelledby="machine-checklist-test-steps" className={styles.panel}>
      <div className={styles.head}>
        <h3 className={styles.title} data-focus-target="test-steps" id="machine-checklist-test-steps" tabIndex={-1}>
          {t.tasks.test_engraving}
        </h3>
        <span className={styles.machine}>{machineLabel(machine)}</span>
      </div>
      <p className={styles.text}>{t.test_engraving_steps}</p>
      <div className={styles.actions}>
        <Button onClick={onBack}>{t.back_to_checklist}</Button>
        <Button onClick={onConfirm} type="primary">
          {t.i_made_test_engraving}
        </Button>
      </div>
    </section>
  );
};

export default TestEngravingSteps;
