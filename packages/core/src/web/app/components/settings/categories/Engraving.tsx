import React from 'react';

import type { DefaultOptionType } from 'antd/es/select';

import { dpiValueMap, type EngraveDpiOption } from '@core/app/constants/resolutions';
import isDev from '@core/helpers/is-dev';
import useI18n from '@core/helpers/useI18n';

import { SettingFormItem, SettingSelect, SettingSwitch, SettingUnitInput, useSettingStore } from '../shared';

function Engraving(): React.JSX.Element {
  const lang = useI18n();
  const { getPreference, setPreference } = useSettingStore();
  const dpiOptions: EngraveDpiOption[] = ['low', 'medium', 'high', 'detailed', 'ultra'];
  const reverseEngravingOptions = [
    { label: lang.settings.bottom_up, value: true },
    { label: lang.settings.top_down, value: false },
  ] as unknown as DefaultOptionType[];

  return (
    <>
      <SettingSelect
        defaultValue={getPreference('engrave_dpi')}
        id="set-engrave-dpi"
        label={lang.resolution.title}
        onChange={(e) => setPreference('engrave_dpi', e)}
        options={dpiOptions.map((value) => ({
          label: `${lang.resolution.values[value]} (${dpiValueMap[value]} DPI)`,
          value,
        }))}
      />
      <SettingSwitch
        checked={getPreference('fast_gradient')}
        id="set-fast-gradient"
        label={lang.settings.fast_gradient}
        onChange={(e) => setPreference('fast_gradient', e)}
        url={lang.settings.help_center_urls.fast_gradient}
      />
      <SettingSelect
        defaultValue={getPreference('reverse-engraving')}
        id="set-reverse-engraving"
        label={lang.settings.engraving_direction}
        onChange={(e) => setPreference('reverse-engraving', e)}
        options={reverseEngravingOptions}
      />
      <SettingSwitch
        checked={getPreference('segmented-engraving')}
        id="set-segmented-engraving"
        label={lang.settings.segmented_engraving}
        onChange={(e) => setPreference('segmented-engraving', e)}
        url={lang.settings.help_center_urls.segmented_engraving}
      />
      {isDev() && (
        <>
          {/* 0 turns the override off: svg-laser-parser only applies a truthy value */}
          <SettingFormItem id="set-hardware-acceleration" label="Padding Accel (0 = off)">
            <SettingUnitInput
              fieldLabel="Padding Accel (0 = off)"
              id="hardware-acceleration"
              max={40000}
              min={0}
              onChange={(val) => setPreference('padding_accel', val)}
              precision={0}
              unit="mm/s^2"
              value={getPreference('padding_accel')}
            />
          </SettingFormItem>
          <SettingFormItem id="set-hardware-acceleration-diode" label="Padding Accel HL (0 = off)">
            <SettingUnitInput
              fieldLabel="Padding Accel HL (0 = off)"
              id="hardware-acceleration-diode"
              max={12000}
              min={0}
              onChange={(val) => setPreference('padding_accel_diode', val)}
              precision={0}
              unit="mm/s^2"
              value={getPreference('padding_accel_diode')}
            />
          </SettingFormItem>
        </>
      )}
    </>
  );
}

export default Engraving;
