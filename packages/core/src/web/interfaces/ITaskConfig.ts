import type {
  GalvoBlendProfile,
  GalvoDither,
  GalvoRunEmission,
  GalvoStrategy,
} from '@core/app/constants/galvo-dev-settings';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { GalvoWorkarea } from '@core/helpers/device/galvoConfig';
import type { BBox } from '@core/interfaces/ICurveEngraving';

import type { IDeviceInfo } from './IDevice';

export interface IBaseConfig {
  codeType?: 'fcode' | 'gcode' | 'preview';
  device?: IDeviceInfo | null;
  enableAutoFocus?: boolean;
  enableDiode?: boolean;
  /** place the job around this point instead of deriving one from the document */
  forceJobOrigin?: [number, number];
  /**
   * Ignore the document's add-ons -- rotary, pass-through, auto feeder, curve engraving and
   * auto shrink. A synthetic scene has no business inheriting transforms meant for the canvas.
   */
  ignoreDocumentAddOns?: boolean;
  isPromark?: boolean;
  model: WorkAreaModel;
  paddingAccel?: null | number;
  shouldMockFastGradient?: boolean;
  shouldUseFastGradient?: boolean;
  supportAccOverrideV1?: boolean;
  supportJobOrigin?: boolean;
  supportPwm?: boolean;
  travelSpeed?: number;
}

export type TAccelerationOverride = Partial<
  Record<'fill' | 'path', Partial<{ a: number; x: number; y: number; z: number }>>
>;

export type TFcodeOptionalConfig = Partial<{
  /**
   * acceleration to calculate task time, not real acceleration used in machine
   */
  acc: number;
  /**
   * set acceleration for real task
   */
  acc_override: TAccelerationOverride;
  af: boolean;
  /**
   * a travel speed
   */
  ats: number;
  /** whether to use firmware burst refresh for 4C printing */
  burst_refresh: boolean;
  /**
   * custom backlash
   */
  cbl: boolean;
  /** Promark: delay between two mark vectors, in us. */
  corner_delay: number;
  /**
   * curve speed limit
   */
  csl: number;
  curve_engraving: {
    acceleration?: number;
    bbox: BBox;
    gap: [number, number];
    points: Array<[number, number, null | number]>;
    safe_height?: number;
  };
  /**
   * diode offset
   */
  diode: [number, number];
  /**
   * diode one way engraving
   */
  diode_owe: boolean;
  /**
   * erode engraving, in mm
   */
  engraving_erode?: number;
  expected_module?: number;
  fg: boolean;
  /** Apply first-pulse suppression when the Promark controller starts each list. */
  first_pulse_killer_enabled: boolean;
  /**
   * HEXA II galvo only, and only read when the model is `fhx2galvo`. Every key below is a
   * developer override with a default inside swiftray's exporter, so leaving one out is not
   * the same as sending its default -- it is what lets the two sides stay in step. See
   * `@core/app/constants/galvo-dev-settings` for what each one does.
   */
  /**
   * How far short of a park the gantry goes first on each axis, mm, so that it arrives moving +Y
   * then +X. Sent from the `galvo-fix-backlash` storage key (5 / 5 when on, 0 / 0 when off); a
   * developer override replaces it.
   */
  galvo_backlash_x: number;
  galvo_backlash_y: number;
  galvo_blank_jump_min: number;
  galvo_blank_jump_wait: number;
  galvo_block: [number, number];
  galvo_block_start_delay: number;
  /**
   * Travel the parked module heads cost the gantry, in mm per edge, matching swiftray's
   * InwardRect. Not widened by the galvo's reach -- the exporter does that itself.
   *
   * DEVELOPMENT ONLY: overrides the exporter's own table so a machine being brought up can be
   * measured without a rebuild. Goes away with helpers/device/galvoWorkRange.
   */
  galvo_boundary: { bottom: number; left: number; right: number; top: number };
  galvo_debug_image: string;
  galvo_dither: GalvoDither;
  galvo_dot_blend_grain: number;
  galvo_dot_blend_line_core: boolean;
  galvo_dot_blend_overlap: number;
  galvo_dot_blend_profile: GalvoBlendProfile;
  galvo_dot_jitter: number;
  /**
   * Run start and end handling (developer overrides; see galvo-dev-settings.ts). Not read by swiftray
   * until its side lands: docs/prd/hexa-ii-galvo/galvo-dot-start-end.md.
   */
  galvo_end_skip_dots: number;
  galvo_end_skip_min_run: number;
  galvo_end_skip_visit: number;
  /**
   * Field lens size in mm, from the mounted head's own config on the machine. Not a developer
   * override: it decides how far the galvo reaches, the block size and whether the drawing is
   * split at all, so it has to be the lens that is actually fitted.
   */
  galvo_field: GalvoWorkarea;
  /**
   * The mounted head's field distortion from its config on the machine, which the exporter
   * pre-distorts every galvo coordinate against (swiftray galvo-field-correction.h). Absent: none.
   */
  galvo_field_correction: { dx: number[]; dy: number[]; field: number; size: number };
  /**
   * Walk every row of blocks left to right instead of as a serpentine, and approach every park
   * from the same side. Read from the `galvo-fix-backlash` storage key, not the dev settings.
   * swiftray reads the two distances above; this stays for one from before it had them.
   */
  galvo_fix_backlash: boolean;
  galvo_hseam_min_cost: boolean;
  galvo_hseam_blend: number;
  galvo_hseam_min_cost_range: number;
  galvo_hseam_spread: number;
  galvo_hseam_walk: number;
  galvo_jump_delay_limit: number;
  galvo_jump_delay_max: number;
  galvo_jump_delay_min: number;
  galvo_jump_speed: number;
  galvo_laser_off_delay: number;
  galvo_laser_on_delay: number;
  galvo_line_blend_emission: GalvoRunEmission;
  galvo_line_blend_overlap: number;
  galvo_line_blend_profile: GalvoBlendProfile;
  galvo_line_blend_segment: number;
  galvo_list_end_wait: number;
  galvo_mark_seams: boolean;
  galvo_max_list_commands: number;
  galvo_mo_delay: number;
  galvo_mopa_pulse_length: number;
  galvo_pass_directions: string;
  galvo_pass_pause: number;
  galvo_passes: number;
  galvo_process_dot_jump_speed: number;
  galvo_process_dot_laser_off_delay: number;
  galvo_process_dot_laser_on_delay: number;
  galvo_process_dot_pitch: number;
  galvo_process_dot_power: number;
  galvo_process_dot_pulse_on_time: number;
  galvo_process_dot_pulse_period: number;
  galvo_scanner_mark_delay: number;
  galvo_scanner_polygon_delay: number;
  galvo_seam_min_cost: boolean;
  galvo_seam_walk_length: number;
  galvo_short_run_off_factor: number;
  galvo_standby: boolean;
  galvo_standby_period: number;
  galvo_standby_width: number;
  galvo_start_comp: boolean;
  galvo_start_comp_gain: string;
  galvo_start_comp_idle: string;
  galvo_start_comp_max: number;
  /**
   * One of laser-phy-simulator's own strategy ids, which settles the whole seam at once.
   * Read before the individual keys above, so one of them still overrides it.
   */
  galvo_strategy: GalvoStrategy;
  galvo_threshold: number;
  galvo_tile_pause: number;
  /** Tone remap of a gradient image before dithering: darkness t -> min + (max - min) x t. */
  /** 'grey:density' points, or 'linear' (developer override; see galvo-dev-settings.ts). */
  galvo_tone_curve: string;
  galvo_tone_max: number;
  galvo_tone_min: number;
  /** gantry travel speed while a galvo layer runs, mm/min; ordinary layers keep using `ts` */
  galvo_ts: number;
  galvo_vseam_blend: number;
  galvo_vseam_spread: number;
  galvo_vseam_walk: number;
  gc: boolean; // output gcode
  /**
   * 4C ink color order by cartridge slot, e.g. 'cymk' (default cmyk)
   */
  ico: string;
  /**
   * Inner engraving: send ";CONFIG INNER_ENGRAVING=1" so Swiftray estimates the job with its inner
   * engraving time model. Jobs without it keep the pre-inner-engraving estimate. 1 for a 3D document.
   */
  inner_engraving: number;
  /** Promark: send ";CONFIG UV=1" so the controller runs the job as a UV source. 1 for UV. */
  is_uv_light: number;
  job_origin: [number, number];
  /** Promark: shortest and longest jump delays in us, scaled by jump length in between. */
  jump_delay_max: number;
  jump_delay_min: number;
  /** Promark: galvo jump speed in mm/s. */
  jump_speed: number;
  /** Promark: laser on / off delays in us. */
  laser_off_delay: number;
  laser_on_delay: number;
  loop_compensation: number;
  /**
   * json string, current storing data for beamo 2 sliding table
   */
  machine_limit_position: string;
  /**
   * Inner engraving: machine-Z quantisation of the STL output, in mm.
   *
   * Every engraved point is snapped to a multiple of this and each distinct value costs one Z
   * move, which on the Promark is dominated by a fixed ~50ms command overhead — so this sets the
   * floor on how long an inner-carving job takes. Coarser buckets trade depth resolution for
   * time. Omit it to keep the backend default (0.01mm). The floor is 0.001mm: smaller values are
   * clamped up to it on both sides, because finer buckets stall the job at runtime.
   */
  machine_z_bucket?: number;
  /** Promark: delay after the last mark vector, in us. */
  marking_delay: number;
  /**
   * clipping mask in [top right bottom left]
   */
  mask: [number, number, number, number];
  /**
   * Inner engraving: how high the workpiece's top surface sits above the focus origin, in mm.
   *
   * Where the beam enters the material, so the refraction compensation is impossible without it.
   * Shape and XY position stay on the frontend; the backend also receives a separate model-Z
   * interval for clipping.
   */
  material_height: number;
  /** Inner engraving: inclusive upper model-Z bound, before refraction compensation, in mm. */
  material_max_z: number;
  /** Inner engraving: inclusive lower model-Z bound, before refraction compensation, in mm. */
  material_min_z: number;
  /**
   * min engraving padding in mm
   */
  mep: number;
  /**
   * mock fg, used for generating path preview gcode
   */
  mfg: boolean;
  min_speed: number;
  /**
   * module offset
   */
  mof: { [key: number]: [number, number] };
  /**
   * multipass compensation
   */
  mpc: boolean;
  /**
   * min printing padding in mm
   */
  mpp: number;
  no_pwm: boolean;
  npw: number; // nozzle pulse width
  nv: number; // nozzle votage
  /**
   * one way printing
   */
  owp: boolean;
  /**
   * printing bottom padding
   */
  pbp: number;
  prespray: [number, number, number, number];
  /** prespray times for beamo2 4C module */
  prespray_times: number;
  /**
   * printing slice height
   */
  psh: number;
  /**
   * printing slice width
   */
  psw: number;
  /**
   *  printing top padding
   */
  ptp: number;
  /**
   * path travel speed
   */
  pts: number; //
  /**
   * Inner engraving: the workpiece's refractive index n.
   *
   * The beam bends at the surface, so the geometric depth and the real focus depth differ. The
   * compensation itself is the backend's (depth / n); <= 1 means no compensation.
   */
  refractive_index: number;
  rev: boolean; // reverse engraving
  /**
   * rotary split overlap, mm
   */
  rotary_overlap?: number;
  /**
   * rotary split height, mm
   */
  rotary_split?: number;
  rotary_y_ratio: number;
  /**
   * whether to move z axis in rotary task to avoid collision, default is true in backend
   */
  rotary_z_motion?: boolean;
  /** s-curve acceleration */
  s_curve: boolean;
  /**
   * whether to split bitmap into segments, default is true in backend
   */
  segment?: boolean;
  /**
   * whether to skip prespray scripts, for fbm2 only now
   */
  skip_prespray: boolean;
  /**
   * rotary position, px
   */
  spin: number;
  /**
   * travel speed
   */
  ts: number;
  /**
   * Whether to use GA optimize cutting order in swiftray, default is true in backend
   */
  use_ga_reorder: boolean;
  /**
   * with vector speed constraint, used for ghost 2.3.4 and before
   */
  vsc: boolean;
  /**
   * vector speed limit
   */
  vsl: number;
  /**
   * selected laser wattage
   */
  watt: number;
  z_offset: number;
}>;

export interface IFcodeConfig extends TFcodeOptionalConfig {
  hardware_name: 'ado1' | 'beambox' | 'beamo' | 'fbb2' | 'hexa' | 'pro' | WorkAreaModel;
  model: WorkAreaModel;
}
