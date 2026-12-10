import React from 'react';

import useI18n from '@core/helpers/useI18n';

import {
  getSettingDescriptionId,
  getSettingLabelId,
  SettingFormItem,
  SettingSwitch,
  SettingUnitInput,
  type SettingUnitInputProps,
  useSettingStore,
} from '../shared';

interface Props {
  unitInputProps: Partial<SettingUnitInputProps>;
}

function Path({ unitInputProps }: Props): React.JSX.Element {
  const lang = useI18n();
  const { getConfig, getPreference, setConfig, setPreference } = useSettingStore();

  return (
    <>
      <SettingSwitch
        checked={getPreference('vector_speed_constraint')}
        description={lang.settings.vector_speed_constraint_description}
        id="set-vector-speed-constraint"
        label={lang.settings.vector_speed_constraint}
        onChange={(e) => setPreference('vector_speed_constraint', e)}
        url={lang.settings.help_center_urls.vector_speed_constraint}
      />
      <SettingFormItem
        description={lang.settings.loop_compensation_description}
        id="set-loop-compensation"
        label={lang.settings.loop_compensation}
        url={lang.settings.help_center_urls.loop_compensation}
      >
        <SettingUnitInput
          {...unitInputProps}
          aria-describedby={getSettingDescriptionId('set-loop-compensation')}
          aria-labelledby={getSettingLabelId('set-loop-compensation')}
          fieldLabel={lang.settings.loop_compensation}
          id="loop-input"
          max={20}
          min={0}
          onChange={(v) => setConfig('loop_compensation', Number(v) * 10)}
          value={getConfig('loop_compensation') / 10}
        />
      </SettingFormItem>
    </>
  );
}

export default Path;
