import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import type { GlobalPreference } from '@core/interfaces/Preference';
import { defaultOffsetsForStore } from '@core/app/constants/layer-module/moduleOffsets';
import { getOS } from '@core/helpers/getOS';

const PreviewSpeedLevel = { FAST: 3, MEDIUM: 2, SLOW: 1 } as const;

const state: GlobalPreference = {
  'af-offset': 0,
  'anti-aliasing': true,
  arrange_buttons: true,
  'auto-full-area-preview': false,
  'auto-switch-tab': true,
  auto_align: true,
  continuous_drawing: false,
  'contour-engine': 'onnx',
  'default-autofocus': false,
  'default-borderless': false,
  'default-diode': false,
  'default-laser-module': LayerModule.LASER_20W_DIODE,
  'diode-one-way-engraving': true,
  diode_offset_x: 70,
  diode_offset_y: 7,
  'enable-custom-backlash': false,
  'enable-custom-preview-height': false,
  'enable-uv-print-file': false,
  engrave_dpi: 'medium',
  fast_gradient: true,
  'font-convert': '2.0',
  'font-substitute': true,
  guide_x0: 0,
  guide_y0: 0,
  image_downsampling: true,
  'keep-preview-result': false,
  layer_color_bar: true,
  low_power: 10,
  'material-region-override': 'auto',
  model: 'fbb1b',
  'model-annotation': {},
  'module-offsets': defaultOffsetsForStore,
  mouse_input_device: getOS() === 'MacOS' ? 'TOUCHPAD' : 'MOUSE',
  'multipass-compensation': true,
  'one-way-printing': true,
  padding_accel: 5000,
  padding_accel_diode: 4500,
  'path-engine': 'swiftray',
  preview_movement_speed_level: PreviewSpeedLevel.SLOW,
  'print-advanced-mode': false,
  'reverse-engraving': false,
  'segmented-engraving': true,
  should_remind_calibrate_camera: true,
  show_banners: true,
  show_grids: true,
  show_guides: false,
  show_rulers: false,
  simplify_clipper_path: false,
  snap_to_object_center: true,
  standard_toolbar: false,
  'task-thumbnail-scope': 'content',
  'use-material-browser': true,
  'use-real-boundary': false,
  'use-union-boundary': true,
  use_ga_reorder: true,
  use_layer_color: true,
  vector_speed_constraint: true,
  work_manager_max_files: 30,
  zoom_with_window: false,
};

const set = <K extends keyof GlobalPreference>(key: K, value: GlobalPreference[K]) => {
  state[key] = value;
};

const update = (payload: Partial<GlobalPreference>) => {
  Object.assign(state, payload);
};

export const useGlobalPreferenceStore = (selector?: (state: GlobalPreference) => Partial<GlobalPreference>) => {
  const allStates = { ...state, set, update };

  return selector ? selector(allStates) : allStates;
};

useGlobalPreferenceStore.getState = () => ({ ...state, set, update });
useGlobalPreferenceStore.setState = (newState: Partial<GlobalPreference>) => {
  Object.assign(state, newState);
};

export const mockSubscribe = jest.fn();

useGlobalPreferenceStore.subscribe = (
  selector: (state: GlobalPreference) => Partial<GlobalPreference>,
  listener: (state: GlobalPreference) => void,
) => {
  mockSubscribe(selector, listener);
};
