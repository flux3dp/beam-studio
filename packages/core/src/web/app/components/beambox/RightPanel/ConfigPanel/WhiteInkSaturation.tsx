import React, { useMemo, useState } from 'react';

import classNames from 'classnames';

import { getWhiteSaturationOptions } from '@core/app/constants/config-options';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import useI18n from '@core/helpers/useI18n';

import ConfigSlider from './ConfigSlider';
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
const WhiteInkSaturation = ({ hasMultiValue, onChange, value }: Props): React.JSX.Element => {
  const MIN_VALUE = 1;
  const MAX_VALUE = 15;
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const simpleMode = !useGlobalPreferenceStore((state) => state['print-advanced-mode']);
  const sliderOptions = useMemo(() => (simpleMode ? getWhiteSaturationOptions(lang) : undefined), [simpleMode, lang]);

  const [preview, setPreview] = useState<null | number>(null);
  const rangeNotice = useRangeNotice({
    field: t.ink_saturation,
    hasMultiValue,
    max: MAX_VALUE,
    min: MIN_VALUE,
    value,
  });

  return (
    <div className={classNames(styles.panel, styles['with-field'])}>
      <ParameterRow>
        <span className={styles.title}>
          <GuideLabel title={t.ink_saturation} topic="whiteSaturation" />
        </span>
        <ConfigValueDisplay
          ariaDescribedBy={rangeNotice.describedBy}
          ariaLabel={t.ink_saturation}
          hasMultiValue={preview === null && hasMultiValue}
          inputId="white-ink-input"
          max={MAX_VALUE}
          min={MIN_VALUE}
          onChange={onChange}
          options={sliderOptions}
          type="modal"
          value={preview ?? value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      <ConfigSlider
        hasMultiValue={hasMultiValue}
        id="white-ink-slider"
        max={MAX_VALUE}
        min={MIN_VALUE}
        onChange={onChange}
        onPreview={setPreview}
        options={sliderOptions}
        type="modal"
        value={value}
      />
      {rangeNotice.notice}
    </div>
  );
};

export default WhiteInkSaturation;
