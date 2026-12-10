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
  const percentage = `${Math.round(10000 * (simTime / simTimeMax)) / 100}%`;

  return (
    <div className={styles.container} id="progress-bar">
      <input
        aria-label={LANG.timeline}
        aria-valuetext={sprintf(LANG.timeline_value, { elapsed: elapsedLabel, total: totalLabel })}
        className="slider"
        max={units.convertTimeUnit(simTimeMax, 'ms', 'm')}
        min={0}
        onChange={(e) => handleSimTimeChange(units.convertTimeUnit(Number(e.target.value), 'm', 'ms'))}
        step={units.convertTimeUnit(0.1, 'ms')}
        style={{
          // @ts-ignore Set variable for css to use
          '--percentage': percentage,
        }}
        type="range"
        value={units.convertTimeUnit(simTime, 'ms', 'm')}
      />
    </div>
  );
}

export default ProgressBar;
