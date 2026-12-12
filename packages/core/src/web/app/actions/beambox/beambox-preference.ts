import { PreviewSpeedLevel } from '@core/app/actions/beambox/constant';
import constant from '@core/app/actions/beambox/constant';
import { CHUCK_ROTARY_DIAMETER, RotaryType } from '@core/app/constants/addOn';
import { DEFAULT_MATERIAL, DEFAULT_SAFETY_MARGIN } from '@core/app/constants/innerEngraving';
import { TabEvents } from '@core/app/constants/ipcEvents';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { ModuleOffsets } from '@core/app/constants/layer-module/moduleOffsets';
import { defaultOffsetsForStore } from '@core/app/constants/layer-module/moduleOffsets';
import { getOS } from '@core/helpers/getOS';
import isWeb from '@core/helpers/is-web';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';
import type { BeamboxPreference, BeamboxPreferenceKey, BeamboxPreferenceValue } from '@core/interfaces/Preference';

const DEFAULT_PREFERENCE: BeamboxPreference = {
  'af-offset': 0,
  'anti-aliasing': true,
  arrange_buttons: true,
  'auto-feeder': false,
  'auto-feeder-scale': 1,
  'auto-switch-tab': true,
  auto_align: true,
  auto_shrink: false,
  borderless: false,
  continuous_drawing: false,
  'contour-engine': 'onnx',
  'crop-task-thumbnail': false,
  'customized-dimension': { fpm1: { height: 150, width: 150 } },
  'default-autofocus': false,
  'default-borderless': false,
  'default-diode': false,
  'default-laser-module': LayerModule.LASER_20W_DIODE,
  'diode-one-way-engraving': true,
  diode_offset_x: constant.diode.defaultOffsetX,
  diode_offset_y: constant.diode.defaultOffsetY,
  'enable-4c': false,
  'enable-4c-prespray-area': true,
  'enable-1064': false,
  'enable-custom-backlash': false,
  'enable-custom-preview-height': false,
  'enable-job-origin': false,
  'enable-uv-print-file': false,
  engrave_dpi: 'medium',
  'extend-rotary-workarea': false,
  fast_gradient: true,
  'font-convert': '2.0',
  'font-substitute': true,
  'frame-before-start': false,
  guide_x0: 0,
  guide_y0: 0,
  image_downsampling: true,
  'inner-engraving': false,
  'inner-engraving-base-height': DEFAULT_MATERIAL.baseHeight,
  'inner-engraving-depth': DEFAULT_MATERIAL.depth,
  'inner-engraving-diameter': DEFAULT_MATERIAL.diameter,
  'inner-engraving-height': DEFAULT_MATERIAL.height,
  'inner-engraving-refractive-index': DEFAULT_MATERIAL.refractiveIndex,
  'inner-engraving-safety-margin': DEFAULT_SAFETY_MARGIN,
  'inner-engraving-shape': DEFAULT_MATERIAL.shape,
  'inner-engraving-width': DEFAULT_MATERIAL.width,
  'inner-engraving-x': DEFAULT_MATERIAL.x,
  'inner-engraving-y': DEFAULT_MATERIAL.y,
  'job-origin': 1,
  'keep-preview-result': false,
  low_power: 10,
  model: 'fbb1b',
  'model-annotation': {},
  'module-offsets': defaultOffsetsForStore,
  mouse_input_device: getOS() === 'MacOS' ? 'TOUCHPAD' : 'MOUSE',
  'multipass-compensation': true,
  'one-way-printing': true,
  padding_accel: 5000,
  padding_accel_diode: 4500,
  'pass-through': false,
  'path-engine': 'swiftray',
  prespray_times: 3,
  preview_movement_speed_level: PreviewSpeedLevel.SLOW,
  'print-advanced-mode': false,
  'promark-safety-door': false,
  'promark-start-button': false,
  'reverse-engraving': false,
  'rotary-chuck-obj-d': CHUCK_ROTARY_DIAMETER,
  'rotary-mirror': false,
  'rotary-overlap': 0,
  'rotary-scale': 1,
  'rotary-split': 0.05,
  'rotary-type': RotaryType.Roller,
  'rotary-y': null,
  rotary_mode: false,
  'segmented-engraving': true,
  should_remind_calibrate_camera: true,
  show_banners: true,
  show_grids: true,
  show_guides: false,
  show_rulers: false,
  simplify_clipper_path: false,
  skip_prespray: false,
  snap_to_object_center: true,
  'swap-4c-ink-order': false,
  'use-real-boundary': false,
  'use-union-boundary': true,
  use_ga_reorder: true,
  use_layer_color: true,
  vector_speed_constraint: true,
  work_manager_max_files: 30,
  workarea: 'fbb1b',
  'workarea-annotation': {},
  zoom_with_window: false,
};

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends object ? (T[K] extends Function ? T[K] : DeepPartial<T[K]>) : T[K];
};

function deepApplyDefaults<T extends { [key: string]: any }>(target: DeepPartial<T>, defaults: T) {
  const keys = Object.keys(defaults) as Array<keyof T>;

  for (const key of keys) {
    const defaultVal = defaults[key];

    if (!(key in target)) {
      target[key] = defaultVal;
    } else if (typeof defaultVal === 'object' && defaultVal !== null && !Array.isArray(defaultVal)) {
      deepApplyDefaults(target[key]!, defaultVal);
    }
  }
}

export const isUsEnglishToolbarDefault = (): boolean => {
  // The picker stores just "en". Only the renderer locale distinguishes US English from other English locales.
  const selectedLanguage = storage.get('active-lang');

  return (!selectedLanguage || selectedLanguage === 'en') && navigator.language.toLowerCase() === 'en-us';
};

class BeamboxPreferenceClass {
  constructor() {
    let preference: BeamboxPreference | null = storage.get('beambox-preference');
    const freshProfile = !preference && !storage.get('last-installed-version');

    if (preference) {
      // migrate renamed key
      const oldValue = preference['vector_speed_contraint' as BeamboxPreferenceKey];

      if (oldValue !== undefined) {
        preference['vector_speed_constraint'] = oldValue as boolean;
        // @ts-expect-error key is former keyof BeamboxPreference
        delete preference['vector_speed_contraint'];
      }

      if (preference['module-offsets']) {
        if (!preference['module-offsets'].ado1) {
          // migrate module-offsets from one level (ador only) to two levels
          preference['module-offsets'] = { ado1: preference['module-offsets'] as ModuleOffsets['ado1'] };
        }
      }

      // update preference from old version (allowing missing fields and used defaults directly)
      // and handle new keys in nested objects
      deepApplyDefaults(preference, DEFAULT_PREFERENCE);
    } else {
      // init beambox-preference; fresh installs default to the V2 ink cartridge, upgrades keep V1
      // fresh installs show rulers except on phone-width web screens; existing users keep their setting
      preference = {
        ...DEFAULT_PREFERENCE,
        show_rulers: !isWeb() || window.innerWidth > 600,
        'swap-4c-ink-order': true,
      };
    }

    // Before the first import, including when setup has already created an initial record.
    // A default in DEFAULT_PREFERENCE would overwrite the pending invitation on every upgrade.
    if (preference['svg-preprocessing'] === undefined && (freshProfile || storage.get('new-user') === true)) {
      preference['svg-preprocessing'] = true;
    }

    // Setup reloads the renderer after the language picker. Capture its final choice once,
    // while new-user is set, and keep the historical off default for upgrades missing the key.
    if (!isWeb() && preference.standard_toolbar == null && storage.get('printer-is-ready')) {
      preference.standard_toolbar = Boolean(storage.get('new-user')) && isUsEnglishToolbarDefault();
    }

    console.log('startup preference', preference);
    storage.set('beambox-preference', preference);
  }

  read<Key extends BeamboxPreferenceKey>(key: Key): BeamboxPreferenceValue<Key> {
    return storage.get('beambox-preference')[key];
  }

  write<Key extends BeamboxPreferenceKey>(
    key: Key,
    value: BeamboxPreferenceValue<Key>,
    shouldNotifyChanges: boolean = true,
  ): void {
    const preference = storage.get('beambox-preference');

    try {
      preference[key] = value;
      storage.set('beambox-preference', preference);
    } catch (error) {
      // Failed opt-ins must not be broadcast as active. Preferences can retry the staged change.
      if (key === 'svg-preprocessing') throw error;

      console.trace('Error writing beambox preference', preference, key, value, error);
    }

    if (shouldNotifyChanges) communicator.send(TabEvents.GlobalPreferenceChanged, key, value);
  }
}

const beamboxPreference = new BeamboxPreferenceClass();

export const migrate = (): void => {
  // Migrate from 0/1 to boolean
  (['rotary_mode', 'enable-job-origin', 'frame-before-start', 'promark-start-button'] as const).forEach((key) => {
    const oldValue = beamboxPreference.read(key);

    if (typeof oldValue === 'number') {
      beamboxPreference.write(key, Boolean(oldValue));
    }
  });
};

export default beamboxPreference;
