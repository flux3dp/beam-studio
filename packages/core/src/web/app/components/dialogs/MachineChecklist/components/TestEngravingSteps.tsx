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
  /** Opens the first project guide's reading edition for this machine */
  onReadGuide: () => void;
}

/**
 * The short reading panel behind "View steps", for models without an approved first project (where
 * the row offers "Make your first project" instead, docs/prd/first-project-guide.md). Below the
 * instructions it links to the guide's reading edition. Reading either records nothing; only
 * "I made a test engraving" sets the row.
 */
const TestEngravingSteps = ({
  machine,
  onBack,
  onConfirm,
  onReadGuide,
}: TestEngravingStepsProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.machine_checklist;

  return (
    <section aria-labelledby="machine-checklist-test-steps" className={styles.panel}>
      <div className={styles.head}>
        <h3 className={styles.title} data-focus-target="test-steps" id="machine-checklist-test-steps" tabIndex={-1}>
          {t.tasks.test_engraving}
        </h3>
        <span className={styles.machine}>{machineLabel(machine)}</span>
      </div>
      <p className={styles.text}>{t.test_engraving_steps}</p>
      <Button className={styles.link} onClick={onReadGuide} type="link">
        {lang.first_project_guide.title_read}
      </Button>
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
