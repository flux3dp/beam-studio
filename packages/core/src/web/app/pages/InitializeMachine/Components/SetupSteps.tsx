import React from 'react';

import { CheckOutlined } from '@ant-design/icons';
import classNames from 'classnames';
import { match } from 'ts-pattern';

import useI18n from '@core/helpers/useI18n';

import styles from './SetupSteps.module.scss';

/** The stages a user would name, not the screens: connection type, guide and test are all "connect". */
export type SetupStep = 'connect' | 'done' | 'machine' | 'promark';

const ORDER: SetupStep[] = ['machine', 'connect', 'done'];
// A Promark is not ready once it is connected: its laser source and lens parameters come next
const PROMARK_ORDER: SetupStep[] = ['machine', 'connect', 'promark', 'done'];

interface SetupStepsProps {
  className?: string;
  current: SetupStep;
  /** Shows the "Promark Settings" stage. Implied when that stage is the current one. */
  hasPromarkStep?: boolean;
}

const SetupSteps = ({ className, current, hasPromarkStep }: SetupStepsProps): React.JSX.Element => {
  const { promark, steps: t } = useI18n().initialize;
  const labels: Record<SetupStep, string> = {
    connect: t.connect,
    done: t.done,
    machine: t.machine,
    promark: promark.settings,
  };
  const order = hasPromarkStep || current === 'promark' ? PROMARK_ORDER : ORDER;
  const currentIndex = order.indexOf(current);

  return (
    <ol aria-label={t.label} className={classNames(styles.steps, className)}>
      {order.map((key, index) => {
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
