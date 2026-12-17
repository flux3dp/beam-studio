import type { PreviewSpeedLevelType } from '@core/app/actions/beambox/constant';
import type { RotaryType } from '@core/app/constants/addOn';
import type { MaterialShape } from '@core/app/constants/innerEngraving';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import type { ModuleOffsets } from '@core/app/constants/layer-module/moduleOffsets';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import type { ModelAnnotation, WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { RotaryObject } from '@core/app/svgedit/rotary/geometry';
import type { MaterialRegion } from '@core/interfaces/IMaterial';

import type { Prettify } from './utils';

export type DocumentState = {
  'auto-feeder': boolean;
  'auto-feeder-height'?: number;
  'auto-feeder-scale': number;
  auto_shrink: boolean;
  borderless: boolean;
  'customized-dimension': Partial<Record<WorkAreaModel, { height: number; width: number }>>;
  'enable-4c': boolean;
  'enable-4c-prespray-area'?: boolean;
  'enable-1064': boolean;
  'enable-autofocus'?: boolean;
  'enable-diode'?: boolean;
  'enable-job-origin': boolean;
  'extend-rotary-workarea': boolean;
  'frame-before-start': boolean;
  'inner-engraving': boolean;
  /** Height from the work platform to the sphere's lowest point, in mm. Sphere only. */
  'inner-engraving-base-height': number;
  /** Material depth (Y) in mm, box only. */
  'inner-engraving-depth': number;
  /** Material diameter in mm, cylinder and sphere only. */
  'inner-engraving-diameter': number;
  /** Lens focal length in mm. A machine property, but swiftray has nowhere else to receive it. */
  /** Material height (Z) in mm. For a sphere this is the liquid surface height above the platform. */
  'inner-engraving-height': number;
  'inner-engraving-refractive-index': number;
  /** How far engraving keeps away from the material surfaces, in mm. */
  'inner-engraving-safety-margin': number;
  'inner-engraving-shape': MaterialShape;
  /** Material width (X) in mm, box only. */
  'inner-engraving-width': number;
  /**
   * Material **centre** in mm from the work area's near-left corner, in scene axes (X right, Y
   * towards the back; see InnerEngraving/utils/coordinates.ts).
   */
  'inner-engraving-x': number;
  'inner-engraving-y': number;
  'job-origin': number;
  'pass-through': boolean;
  'pass-through-height'?: number;
  prespray_times: number;
  'promark-safety-door': boolean;
  'promark-start-button': boolean;
  'rotary-chuck-obj-d': number;
  'rotary-mirror': boolean;
  'rotary-object'?: RotaryObject;
  'rotary-overlap': number;
  'rotary-scale': number; // extra rotary scale when exporting
  'rotary-split': number;
  'rotary-type': RotaryType;
  'rotary-y': null | number;
  rotary_mode: boolean;
  skip_prespray: boolean;
  /** Dev only: cartridge with M/Y slots swapped (CYMK) */
  'swap-4c-ink-order'?: boolean;
  workarea: WorkAreaModel;
  'workarea-annotation'?: ModelAnnotation;
};
export type DocumentStateKey = keyof DocumentState;

/** `ask` shows the prompt every time; any other value answers it without asking */
export type SymbolConflictPreference<Choice extends string> = 'ask' | Choice;

/**
 * Global Preference Store
 * Use useGlobalPreferenceStore.subscribe to subscribe to changes outside of React components if needed.
 */
export type GlobalPreference = {
  'af-offset': number;
  'anti-aliasing': boolean;
  arrange_buttons: boolean;
  /** Unset until the user touches the switch, so the default can change later; the store resolves it */
  'auto-full-area-preview'?: boolean;
  'auto-switch-tab': boolean;
  auto_align: boolean;
  continuous_drawing: boolean;
  'contour-engine': 'onnx' | 'opencv';
  'default-autofocus': boolean;
  'default-borderless': boolean;
  'default-diode': boolean;
  'default-laser-module': LayerModuleType;
  'diode-one-way-engraving': boolean;
  diode_offset_x: number;
  diode_offset_y: number;
  'enable-custom-backlash': boolean;
  'enable-custom-preview-height': boolean;
  'enable-uv-print-file': boolean;
  engrave_dpi: EngraveDpiOption;
  fast_gradient: boolean;
  'font-convert': '1.0' | '2.0';
  'font-substitute': boolean;
  guide_x0: number;
  guide_y0: number;
  image_downsampling: boolean;
  'import-module'?: LayerModuleType;
  'keep-preview-result': boolean;
  /** The layer colour bar under the canvas. Unset means on: the store resolves it, so the default can change later */
  layer_color_bar?: boolean;
  low_power: number;
  /** Material Browser catalog region; 'auto' = detect from language + timezone (also drives mm vs inch display) */
  'material-region-override': 'auto' | MaterialRegion;
  /** model: default workarea model */
  model: WorkAreaModel;
  'model-annotation'?: ModelAnnotation;
  'module-offsets': ModuleOffsets;
  mouse_input_device: 'MOUSE' | 'TOUCHPAD';
  'multipass-compensation': boolean;
  'one-way-printing': boolean;
  padding_accel: number;
  padding_accel_diode: number;
  'path-engine': 'fluxghost' | 'swiftray';
  preview_movement_speed_level: PreviewSpeedLevelType;
  'print-advanced-mode': boolean;
  'reverse-engraving': boolean;
  'segmented-engraving': boolean;
  should_remind_calibrate_camera: boolean;
  show_banners: boolean;
  show_grids: boolean;
  show_guides: boolean;
  show_rulers: boolean;
  simplify_clipper_path: boolean;
  /** Auto Align also snaps to objects detected in the camera preview */
  snap_to_object_center: boolean;
  standard_toolbar: boolean;
  /** Older profiles without a saved choice use local SVG preprocessing by default. */
  'svg-preprocessing'?: boolean;
  /** docs/prd/symbol.md §5.11 A: inserting a symbol whose layer name is already on the canvas; unset = ask */
  'symbol-layer-conflict'?: SymbolConflictPreference<'canvas' | 'symbol'>;
  /** §5.11 C: moving instances to another layer; unset = ask */
  'symbol-move-layer'?: SymbolConflictPreference<'rewrite' | 'stay'>;
  /** §5.11 B: inserting a symbol whose name the file already has; unset = ask */
  'symbol-name-conflict'?: SymbolConflictPreference<'keep' | 'replace'>;
  'task-thumbnail-scope': 'content' | 'workarea';
  /**
   * Auto turn on auto-exposure if possible when previewing
   */
  'use-auto-exposure'?: boolean;
  /** Material Browser instead of the legacy preset dropdown (only where checkMaterialBrowser() allows) */
  'use-material-browser': boolean;
  'use-real-boundary': boolean;
  'use-union-boundary': boolean;
  /** Use GA optimize cutting order in swiftray */
  use_ga_reorder: boolean;
  use_layer_color: boolean;
  vector_speed_constraint: boolean;
  /** Job history: finished runs kept across machines, 0–1000; 0 turns history off */
  work_manager_max_files: number;
  zoom_with_window: boolean;
};
export type GlobalPreferenceKey = keyof GlobalPreference;

// The store exposes a boolean even while the platform default is still in effect.
export type BeamboxPreference = DocumentState &
  Omit<GlobalPreference, 'standard_toolbar'> & { standard_toolbar?: boolean };
export type BeamboxPreferenceKey = Prettify<keyof BeamboxPreference>;
export type BeamboxPreferenceValue<T extends BeamboxPreferenceKey> = BeamboxPreference[T];
