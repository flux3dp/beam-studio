import type { ILang } from '@core/interfaces/ILang';

import type { GuideTopic } from './topics';

/** Keep the existing layer and inner engraving help in sync with their illustrated versions. */
export const getGuideText = (lang: ILang): Record<GuideTopic, string> => {
  const t = lang.beambox.right_panel.laser_panel;
  const inner = lang.inner_engraving_settings;

  return {
    ...t.guide.tips,
    adaptiveDwell: t.fill_dwell_adaptive_hint,
    adaptiveSpacing: inner.adaptive_layer_height_hint,
    backlash: t.adjust_backlash_desc,
    commonLine: t.common_line_desc,
    dwell: t.fill_dwell_hint,
    fillCaps: inner.fill_caps_hint,
    focusStep: t.stepwise_focusing_desc,
    highQuality: t.high_quality_desc,
    interleave: t.fill_interleave_hint,
    kerf: t.kerf_desc,
    laserFrequency: t.laser_frequency_desc,
    layerSpacing: inner.layer_height_hint_line,
    lowerFocus: t.lower_focus_desc,
    minSpacing: inner.min_layer_height_hint,
    oneWay: t.one_way_engraving_desc,
    overscan: t.adjust_min_overscanning_desc,
    scoreOnly: t.score_only_desc,
    shellSpacing: inner.layer_height_hint_dot_fill,
    singleColor: t.single_color_desc,
    solid: inner.thick_contour_hint,
    texture: t.texture_desc,
    uvFrequency: t.frequency_hint_uv,
    wobble: t.wobble_desc,
  };
};
