import React, { useMemo, useState } from 'react';

import classNames from 'classnames';

import { getSpeedOptions } from '@core/app/constants/config-options';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useStorageStore } from '@core/app/stores/storageStore';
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
const WhiteInkSpeed = ({ hasMultiValue, onChange, value }: Props): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const simpleMode = !useGlobalPreferenceStore((state) => state['print-advanced-mode']);

  const sliderOptions = useMemo(() => (simpleMode ? getSpeedOptions(lang) : undefined), [simpleMode, lang]);

  const isInch = useStorageStore((state) => state.isInch);
  const { decimal, display: displayUnit } = useMemo(() => {
    return isInch ? { decimal: 2, display: 'in/s' } : { decimal: 1, display: 'mm/s' };
  }, [isInch]);
  const workarea = useDocumentStore((state) => state.workarea);
  const { maxValue, minValue } = useMemo(() => {
    const workareaObj = getWorkarea(workarea);

    return { maxValue: workareaObj.maxSpeed, minValue: workareaObj.minSpeed };
  }, [workarea]);

  const [preview, setPreview] = useState<null | number>(null);
  const rangeNotice = useRangeNotice({
    decimal,
    field: t.speed,
    hasMultiValue,
    max: maxValue,
    min: minValue,
    unit: displayUnit,
    value,
  });

  return (
    <div className={classNames(styles.panel, styles['with-field'])}>
      <ParameterRow>
        <span className={styles.title}>
          <GuideLabel title={t.speed} topic="whiteSpeed" />
        </span>
        <ConfigValueDisplay
          ariaDescribedBy={rangeNotice.describedBy}
          ariaLabel={t.speed}
          decimal={decimal}
          hasMultiValue={preview === null && hasMultiValue}
          inputId="white-speed-input"
          max={maxValue}
          min={minValue}
          onChange={onChange}
          options={sliderOptions}
          unit={displayUnit}
          value={preview ?? value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      <ConfigSlider
        decimal={decimal}
        hasMultiValue={hasMultiValue}
        id="white-speed"
        isGradient
        max={maxValue}
        min={minValue}
        onChange={onChange}
        onPreview={setPreview}
        options={sliderOptions}
        step={0.1}
        type="modal"
        unit={displayUnit}
        value={value}
      />
      {rangeNotice.notice}
    </div>
  );
};

export default WhiteInkSpeed;
