import React from 'react';

import type { DefaultOptionType } from 'antd/es/select';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { hasSwiftray } from '@core/helpers/api/swiftray-client';
import useI18n from '@core/helpers/useI18n';

import { SettingSelect, SettingSwitch, useSettingStore } from '../../shared';

function Performance(): React.JSX.Element {
  const lang = useI18n();
  const { getPreference, setPreference } = useSettingStore();

  // Follow other tabs until the user stages a local edit.
  useGlobalPreferenceStore((state) => state['svg-preprocessing']);

  const imageDownSamplingOptions = [
    { label: lang.settings.bitmap_resolution_reduced, value: true },
    { label: lang.settings.bitmap_resolution_standard, value: false },
  ] as unknown as DefaultOptionType[];

  const isUsingSwiftray = getPreference('path-engine') === 'swiftray';

  return (
    <>
      <SettingSelect
        defaultValue={getPreference('image_downsampling')}
        description={lang.settings.image_downsampling_description}
        id="set-bitmap-quality"
        label={lang.settings.image_downsampling}
        onChange={(e) => setPreference('image_downsampling', e)}
        options={imageDownSamplingOptions}
        url={lang.settings.help_center_urls.image_downsampling}
      />
      <SettingSwitch
        checked={getPreference('anti-aliasing')}
        id="set-anti-aliasing"
        label={lang.settings.anti_aliasing}
        onChange={(e) => setPreference('anti-aliasing', e)}
        url={lang.settings.help_center_urls.anti_aliasing}
      />
      <SettingSwitch
        checked={getPreference('simplify_clipper_path')}
        description={lang.settings.simplify_clipper_path_description}
        id="set-simplify-clipper-path"
        label={lang.settings.simplify_clipper_path}
        onChange={(e) => setPreference('simplify_clipper_path', e)}
        url={lang.settings.help_center_urls.simplify_clipper_path}
      />
      {hasSwiftray && (
        <SettingSwitch
          checked={isUsingSwiftray}
          id="path-engine"
          label={lang.settings.calculation_optimization}
          onChange={(e) => setPreference('path-engine', e ? 'swiftray' : 'fluxghost')}
          url={lang.settings.help_center_urls.calculation_optimization}
        />
      )}
      {hasSwiftray && isUsingSwiftray && (
        <SettingSwitch
          checked={getPreference('use_ga_reorder')}
          id="use-ga-reorder"
          label={lang.settings.vector_order_optimization}
          onChange={(e) => setPreference('use_ga_reorder', e)}
        />
      )}
      <SettingSwitch
        checked={getPreference('svg-preprocessing') === true}
        description={lang.settings.svg_preprocessing_description}
        id="svg-preprocessing"
        label={lang.settings.svg_preprocessing}
        onChange={(enabled) => setPreference('svg-preprocessing', enabled)}
      />
    </>
  );
}

export default Performance;
