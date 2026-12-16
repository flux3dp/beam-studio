import React from 'react';

import { sprintf } from 'sprintf-js';

import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import styles from './ProgressBar.module.scss';

interface Props {
  /** Localised elapsed duration, spoken with the total as the slider value. */
  elapsedLabel: string;
  handleSimTimeChange: (value: number) => void;
  simTime: number;
  simTimeMax: number;
  /** Localised total duration. */
  totalLabel: string;
}

function ProgressBar({ elapsedLabel, handleSimTimeChange, simTime, simTimeMax, totalLabel }: Props): React.JSX.Element {
  const LANG = useI18n().beambox.path_preview;
  // Native ranges snap to a multiple of step. Keep the last tick on the exact job end.
  const duration = units.convertTimeUnit(simTimeMax, 'ms', 'm');
  const tick = units.convertTimeUnit(0.1, 'ms');
  const maximum = Math.max(tick, Math.ceil(duration / tick) * tick);
  const percentage = `${Math.round(10000 * (simTime / simTimeMax)) / 100}%`;

  return (
    <div className={styles.container} id="progress-bar">
      <input
        aria-label={LANG.timeline}
        aria-valuetext={sprintf(LANG.timeline_value, { elapsed: elapsedLabel, total: totalLabel })}
        className="slider"
        max={maximum}
        min={0}
        onChange={(e) => {
          const value = Number(e.target.value);

          handleSimTimeChange(value >= maximum ? simTimeMax : units.convertTimeUnit(value, 'm', 'ms'));
        }}
        step={tick}
        style={{
          // @ts-ignore Set variable for css to use
          '--percentage': percentage,
        }}
        type="range"
        value={simTime >= simTimeMax ? maximum : units.convertTimeUnit(simTime, 'ms', 'm')}
      />
    </div>
  );
}

export default ProgressBar;
