import React from 'react';

import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import ConfigValueDisplay from './ConfigValueDisplay';
import GuideLabel from './guide/GuideLabel';
import { ParameterRow } from './ParameterHelp';
import useRangeNotice from './useRangeNotice';
import styles from './WhiteInkSettingsModal.module.scss';

interface Props {
  hasMultiValue?: boolean;
  onChange: (val: number) => void;
  value: number;
}

// TODO: add test
const WhiteInkRepeat = ({ hasMultiValue, onChange, value }: Props): React.JSX.Element => {
  const MIN_VALUE = 1;
  const MAX_VALUE = 100;
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;

  const rangeNotice = useRangeNotice({
    field: t.repeat,
    hasMultiValue,
    max: MAX_VALUE,
    min: MIN_VALUE,
    value,
  });

  return (
    <div className={classNames(styles.panel, styles['with-field'])}>
      <ParameterRow>
        <span className={styles.title}>
          <GuideLabel title={t.repeat} topic="whiteRepeat" />
        </span>
        <ConfigValueDisplay
          ariaDescribedBy={rangeNotice.describedBy}
          ariaLabel={t.repeat}
          hasMultiValue={hasMultiValue}
          inputId="white-repeat-input"
          max={MAX_VALUE}
          min={MIN_VALUE}
          onChange={onChange}
          type="modal"
          value={value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      {rangeNotice.notice}
    </div>
  );
};

export default WhiteInkRepeat;
