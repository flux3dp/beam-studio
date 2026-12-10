import React from 'react';

import type { PreviewSpeedLevelType } from '@core/app/actions/beambox/constant';
import { PreviewSpeedLevel } from '@core/app/actions/beambox/constant';
import { hasSwiftray } from '@core/helpers/api/swiftray-client';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';

import { SettingSelect, SettingSwitch, useSettingStore } from '../shared';

function Camera(): React.JSX.Element {
  const lang = useI18n();
  const { getPreference, setPreference } = useSettingStore();
  const previewMovementSpeedOptions = [
    { label: lang.settings.low, value: PreviewSpeedLevel.SLOW },
    { label: lang.settings.medium, value: PreviewSpeedLevel.MEDIUM },
    { label: lang.settings.high, value: PreviewSpeedLevel.FAST },
  ];

  return (
    <>
      <SettingSelect
        defaultValue={getPreference('preview_movement_speed_level')}
        id="set-camera-preview-speed-level"
        label={lang.settings.preview_movement_speed}
        onChange={(e) => setPreference('preview_movement_speed_level', Number.parseInt(e, 10) as PreviewSpeedLevelType)}
        options={previewMovementSpeedOptions}
      />
      <SettingSwitch
        checked={getPreference('enable-custom-preview-height')}
        id="set-enable-custom-preview-height"
        label={lang.settings.custom_preview_height}
        onChange={(e) => setPreference('enable-custom-preview-height', e)}
      />
      <SettingSwitch
        checked={getPreference('keep-preview-result')}
        id="set-keep-preview-result"
        label={lang.settings.keep_preview_result}
        onChange={(e) => setPreference('keep-preview-result', e)}
      />
      <SettingSwitch
        checked={!!getPreference('auto-full-area-preview')}
        description={lang.settings.auto_full_area_preview_description}
        id="set-auto-full-area-preview"
        label={lang.settings.auto_full_area_preview}
        onChange={(e) => setPreference('auto-full-area-preview', e)}
      />
      {!isWeb() && hasSwiftray && (
        <SettingSwitch
          checked={getPreference('contour-engine') === 'onnx'}
          id="set-ai-contour-detection"
          label={lang.settings.ai_contour_detection}
          onChange={(e) => setPreference('contour-engine', e ? 'onnx' : 'opencv')}
          tooltip={lang.settings.ai_contour_detection_tooltip}
        />
      )}
    </>
  );
}

export default Camera;
