import React, { useMemo } from 'react';

import type { AnnotatedWorkareaModel } from '@core/app/constants/workarea-constants';
import { getWorkarea, workareaOptions } from '@core/app/constants/workarea-constants';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { getToolbarLabels } from '@core/app/lang/toolbarLabels';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { checkMaterialBrowser, materialBrowserRegions } from '@core/helpers/checkFeature';
import { decodeWorkareaAnnotation, encodeWorkareaAnnotation } from '@core/helpers/device/workarea-annotation';
import isDev from '@core/helpers/is-dev';
import useI18n from '@core/helpers/useI18n';

import { SettingSelect, SettingSwitch, type SettingUnitInputProps, useSettingStore, XYItem } from '../../shared';

interface Props {
  unitInputProps: Partial<SettingUnitInputProps>;
}

function Workarea({ unitInputProps }: Props): React.JSX.Element {
  const lang = useI18n();
  const { getConfig, getPreference, setConfig, setPreference } = useSettingStore();

  const initModel = useMemo(() => {
    const model = getPreference('model');
    const annotation = getPreference('model-annotation');

    return encodeWorkareaAnnotation(model, annotation);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);
  const selectedModel = getPreference('model');
  const workarea = getWorkarea(selectedModel);

  // An already-open Preferences dialog also follows other tabs until the user stages an edit.
  useGlobalPreferenceStore((state) => state.standard_toolbar);
  useGlobalPreferenceStore((state) => state.arrange_buttons);
  useGlobalPreferenceStore((state) => state.layer_color_bar);
  useGlobalPreferenceStore((state) => state['task-thumbnail-scope']);

  const isMobile = useIsMobile();
  const toolbar = getToolbarLabels(lang);
  const showGuides = getPreference('show_guides');
  const standardToolbar = getPreference('standard_toolbar');

  const unitOptions = [
    { label: lang.menu.mm, value: 'mm' },
    { label: lang.menu.inches, value: 'inches' },
  ];

  return (
    <>
      <SettingSelect
        defaultValue={getConfig('default-units')}
        id="set-default-units"
        label={lang.settings.default_units}
        onChange={(e) => setConfig('default-units', e)}
        options={unitOptions}
      />
      <SettingSelect
        defaultValue={initModel}
        id="set-default-model"
        label={lang.settings.default_beambox_model}
        onChange={(e: AnnotatedWorkareaModel) => {
          const { annotation, workarea: newModel } = decodeWorkareaAnnotation(e);

          const { displayHeight, height, width } = getWorkarea(newModel);
          const maxY = displayHeight ?? height;

          // Guide origins are stored in mm, even when the input displays inches.
          if (getPreference('guide_x0') > width) setPreference('guide_x0', width);

          if (getPreference('guide_y0') > maxY) setPreference('guide_y0', maxY);

          const annotations = { ...getPreference('model-annotation') };
          const key = newModel as keyof typeof annotation;

          // An unannotated model must not leave an own key with value
          // undefined. Such keys make an otherwise reverted draft dirty.
          if (annotation[key]) annotations[key] = annotation[key];
          else delete annotations[key];

          setPreference('model', newModel);
          setPreference('model-annotation', annotations);
        }}
        options={workareaOptions}
      />
      <SettingSwitch
        checked={showGuides}
        id="set-guide"
        label={lang.settings.guides}
        onChange={(e) => setPreference('show_guides', e)}
      />
      {showGuides && (
        <XYItem
          id="set-guide-axis"
          label={lang.settings.guides_origin}
          maxX={workarea.width}
          maxY={workarea.displayHeight ?? workarea.height}
          minX={0}
          minY={0}
          onChange={(axis, val) => setPreference(`guide_${axis}0`, val)}
          unitInputProps={unitInputProps}
          values={[getPreference('guide_x0'), getPreference('guide_y0')]}
        />
      )}
      {!isMobile && (
        <>
          <SettingSwitch
            checked={standardToolbar}
            id="standard-toolbar"
            label={toolbar.standard}
            onChange={(value) => setPreference('standard_toolbar', value)}
          />
          <SettingSwitch
            checked={getPreference('arrange_buttons')}
            disabled={!standardToolbar}
            id="arrange-buttons"
            label={toolbar.arrange_buttons}
            onChange={(value) => setPreference('arrange_buttons', value)}
          />
          <SettingSwitch
            checked={getPreference('layer_color_bar') !== false}
            id="layer-color-bar-switch"
            label={getLayerColorBarLabels(lang).title}
            onChange={(value) => setPreference('layer_color_bar', value)}
          />
        </>
      )}
      <SettingSwitch
        checked={getPreference('auto-switch-tab')}
        id="auto-switch-tab"
        label={lang.settings.auto_switch_tab}
        onChange={(e) => setPreference('auto-switch-tab', e)}
      />
      <SettingSwitch
        checked={getPreference('continuous_drawing')}
        id="set-continuous-drawing"
        label={lang.settings.continuous_drawing}
        onChange={(e) => setPreference('continuous_drawing', e)}
        url={lang.settings.help_center_urls.continuous_drawing}
      />
      {isDev() && (
        <SettingSwitch
          checked={getPreference('enable-custom-backlash')}
          id="set-enable-custom-backlash"
          label={lang.settings.enable_custom_backlash}
          onChange={(e) => setPreference('enable-custom-backlash', e)}
        />
      )}
      {checkMaterialBrowser() && (
        <>
          <SettingSwitch
            checked={getPreference('use-material-browser')}
            id="set-use-material-browser"
            label={lang.beambox.material_browser.settings_use}
            onChange={(e) => setPreference('use-material-browser', e)}
          />
          {materialBrowserRegions.length > 1 && (
            // Only meaningful once the browser is released in more than one region
            <SettingSelect
              defaultValue={getPreference('material-region-override')}
              id="set-material-region"
              label={lang.beambox.material_browser.settings_region}
              onChange={(e) => setPreference('material-region-override', e)}
              options={(['auto', ...materialBrowserRegions] as const).map((value) => ({
                label: lang.beambox.material_browser.regions[value],
                value,
              }))}
            />
          )}
        </>
      )}
      <SettingSwitch
        checked={getPreference('enable-uv-print-file')}
        id="set-enable-uv-print-file"
        label={lang.settings.enable_uv_print_file}
        onChange={(e) => setPreference('enable-uv-print-file', e)}
        url={lang.settings.help_center_urls.uv_print_export}
      />
      <SettingSwitch
        checked={getPreference('print-advanced-mode')}
        id="print-advanced-mode"
        label={lang.settings.printer_advanced_mode}
        onChange={(e) => setPreference('print-advanced-mode', e)}
      />
      <SettingSwitch
        checked={getPreference('use-real-boundary')}
        id="use-real-boundary"
        label={lang.settings.use_real_boundary}
        onChange={(e) => setPreference('use-real-boundary', e)}
        tooltip={lang.settings.use_real_boundary_tooltip}
      />
      <SettingSelect
        description={lang.settings.thumbnail_scope_description}
        id="task-thumbnail-scope"
        label={lang.settings.thumbnail_scope}
        onChange={(value) => setPreference('task-thumbnail-scope', value)}
        options={[
          { label: lang.settings.thumbnail_scope_workarea, value: 'workarea' },
          { label: lang.settings.thumbnail_scope_content, value: 'content' },
        ]}
        value={getPreference('task-thumbnail-scope')}
      />
    </>
  );
}

export default Workarea;
