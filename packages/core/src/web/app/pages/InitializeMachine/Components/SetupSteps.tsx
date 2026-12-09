import React from 'react';

import { CheckOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { match } from 'ts-pattern';

import useI18n from '@core/helpers/useI18n';

import styles from './SetupSteps.module.scss';

/** The stages a user would name, not the screens: connection type, guide and test are all "connect". */
export type SetupStep = 'connect' | 'done' | 'machine';

const ORDER: SetupStep[] = ['machine', 'connect', 'done'];

interface SetupStepsProps {
  className?: string;
  current: SetupStep;
}

const SetupSteps = ({ className, current }: SetupStepsProps): React.JSX.Element => {
  const t = useI18n().initialize.steps;
  const labels: Record<SetupStep, string> = { connect: t.connect, done: t.done, machine: t.machine };
  const currentIndex = ORDER.indexOf(current);

  return (
    <ol aria-label={t.label} className={classNames(styles.steps, className)}>
      {ORDER.map((key, index) => {
        const state = match(Math.sign(index - currentIndex))
          .with(-1, () => 'done' as const)
          .with(0, () => 'current' as const)
          .otherwise(() => 'todo' as const);

        return (
          <li
            aria-current={state === 'current' ? 'step' : undefined}
            className={classNames(styles.step, styles[state])}
            key={key}
          >
            <span aria-hidden className={styles.marker}>
              {state === 'done' ? <CheckOutlined /> : index + 1}
            </span>
            <span className={styles.label}>{labels[key]}</span>
          </li>
        );
      })}
    </ol>
  );
};

export default SetupSteps;
