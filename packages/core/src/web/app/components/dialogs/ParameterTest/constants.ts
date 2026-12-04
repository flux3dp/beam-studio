import type { Head } from './types';

/** A coupon gets one slot; the board is cut into these, from its top left. */
export const SLOT_SIZE_MM = 60;
/** Kept clear along every board edge. */
export const BOARD_MARGIN_MM = 5;

/**
 * Pass limits, in mm. Provisional (PRD open decision 1): set from one day on stainless with the Mopa head,
 * to be revised once the flow has run on the CO2 head.
 */
export const FOCUS_TOLERANCE_MM = 0.15;
export const WORK_HEIGHT_TOLERANCE_MM = 0.2;
export const SURFACE_SPREAD_LIMIT_MM: Record<Head, number> = { GALVO_CO2: 0.5, GALVO_MOPA: 0.3 };

/** The nozzle's focus distance: what the autofocus drives the distance sensor to. */
export const NOZZLE_FOCUS_MM = 183.6;

/** Where the distance sensor sits relative to the nozzle, mm: reading a point takes the gantry to point - this. */
export const SENSOR_OFFSET_MM = { x: -75.1, y: 2.5 } as const;

/** Exposures of the two machine photos; 300 is what a bright metal sheet needed, 1500 the usual. */
export const MACHINE_PHOTO_EXPOSURES = [1500, 300] as const;

export interface TestAxis {
  key: string;
  label: string;
  unit: string;
  values: number[];
}

export interface TestDefinition {
  /** false until the coupon for it exists; listed all the same, so the whole sequence shows */
  available: boolean;
  heads: Head[];
  /** what to look for on its coupon, where "the best cell" needs saying */
  hint?: string;
  id: string;
  /**
   * how its coupon is answered when not by "best cell + acceptable cells": two ends of a ladder, pass / fail, or
   * a whole row at a time (the columns only vary the pattern)
   */
  judge?: 'ladder' | 'pass' | 'row';
  name: string;
  /** not a goal of its own: holds no later stage back; a test that needs its values still waits for them */
  optional?: boolean;
  /** what the test writes into the parameter sheet */
  outputs: string[];
  stage: 0 | 1 | 2 | 3 | 4 | 5;
}

export const STAGE_NAMES = ['前置', '圖層', '進階', '色階', '拼接', '驗收'] as const;

const BOTH: Head[] = ['GALVO_CO2', 'GALVO_MOPA'];

export const TESTS: TestDefinition[] = [
  { available: false, heads: BOTH, id: '0-1', name: '畸變檢查片', outputs: [], stage: 0 },
  { available: false, heads: BOTH, id: '0-2', name: '場鏡均勻性', outputs: [], stage: 0 },
  { available: true, heads: BOTH, id: '1-1', name: '點陣：功率 × 打點時間', outputs: ['power', 'dottingTime'], stage: 1 },
  { available: true, heads: ['GALVO_MOPA'], id: '1-2', name: '頻率 × 脈寬', outputs: ['frequency', 'pulseWidth'], stage: 1 },
  { available: true, heads: BOTH, id: '1-3', name: '線：功率 × 速度', optional: true, outputs: ['linePower', 'speed'], stage: 1 },
  { available: true, heads: BOTH, id: '1-4', name: '解析度 × 打點時間', outputs: ['dpi', 'dottingTime'], stage: 1 },
  // job-wide and applied once at job start: no layer override can vary it, so it needs one job per candidate
  {
    available: true,
    heads: BOTH,
    hint: '每格是一排細直線，各欄的線距不同；一整列當成一個選項。延遲不夠時，相鄰兩排的點會往相反方向偏，線變成鋸齒、變寬變糊，也會變淡。以最下面一列（延遲最長）為基準，往上找「每一欄的線都還一樣細、一樣直」的最上面一列。窄線距的幾欄最容易看出差別，可以用放大鏡或手機微距。',
    id: '2-0',
    judge: 'row',
    name: '跳躍延遲（每一列一份工作）',
    outputs: ['galvo_jump_delay_min'],
    stage: 2,
  },
  { available: true, heads: BOTH, id: '2-1', name: '關光 × 開光延遲（拖尾）', outputs: ['galvo_laser_off_delay', 'galvo_laser_on_delay'], stage: 2 },
  { available: true, heads: ['GALVO_CO2'], id: '2-2', name: '起點補償：補償量 × 欠量上限', outputs: ['galvo_start_comp_gain_scale', 'galvo_start_comp_max'], stage: 2 },
  { available: true, heads: ['GALVO_CO2'], id: '2-3', name: '結尾處理：長段略過 × 短段停留', outputs: ['galvo_end_skip_dots', 'galvo_short_run_off_factor'], stage: 2 },
  // tuning rather than a prerequisite: without it the tone stays 0 / 1 / linear (TONE_DEFAULTS)
  { available: true, heads: BOTH, id: '3-1', judge: 'ladder', name: '灰階階梯與色階曲線', optional: true, outputs: ['galvo_tone_min', 'galvo_tone_max'], stage: 3 },
  { available: false, heads: BOTH, id: '4-1', name: '接縫候選比較', outputs: [], stage: 4 },
  { available: true, heads: BOTH, id: '5-1', judge: 'pass', name: '驗收：實際圖片', outputs: [], stage: 5 },
];

/**
 * What every coupon is exported with unless the record says otherwise. The exporter's own defaults for these
 * are results of one test (dense board, CO2, 80 us): a tone curve, and the handling of a run's start and end.
 * A parameter test starts from the picture's tone untouched and from runs engraved as they are.
 */
export const TEST_DEFAULTS = {
  galvo_end_skip_dots: 0,
  galvo_short_run_off_factor: 0,
  galvo_start_comp: false,
  galvo_tone_curve: 'linear',
  galvo_tone_max: 1,
  galvo_tone_min: 0,
} as const;

/** Job settings a test measures that only the finished picture is engraved with: a coupon's black stays every dot. */
export const PICTURE_ONLY_KEYS = ['galvo_tone_max', 'galvo_tone_min'];

/** Axis keys that describe a coupon's pattern, not a setting: shown on the coupon, never written to the sheet. */
export const PATTERN_KEYS = ['lineGap'];

export const PARAMETER_LABELS: Record<string, { label: string; unit: string }> = {
  dottingTime: { label: '打點時間', unit: 'µs' },
  dpi: { label: '解析度', unit: 'DPI' },
  frequency: { label: '頻率', unit: 'kHz' },
  galvo_jump_delay_min: { label: '跳躍延遲（最短）', unit: 'µs' },
  galvo_end_skip_dots: { label: '長段結尾略過', unit: '顆' },
  galvo_laser_off_delay: { label: '關光延遲', unit: 'µs' },
  galvo_laser_on_delay: { label: '開光延遲', unit: 'µs' },
  galvo_short_run_off_factor: { label: '短段關光等待倍數', unit: '倍' },
  galvo_start_comp: { label: '起點補償（1＝開）', unit: '' },
  galvo_start_comp_gain_scale: { label: '起點補償量', unit: '倍' },
  galvo_start_comp_max: { label: '欠量上限', unit: 'µs' },
  galvo_tone_max: { label: '點陣密度上限', unit: '' },
  galvo_tone_min: { label: '點陣密度下限', unit: '' },
  lineGap: { label: '線距', unit: 'mm' },
  linePower: { label: '功率（線）', unit: '%' },
  power: { label: '功率（點陣）', unit: '%' },
  pulseWidth: { label: '脈寬', unit: 'ns' },
  speed: { label: '速度', unit: 'mm/s' },
};

export interface CouponSpec {
  /**
   * dots: a dithered black block, dotted at the layer's dotting time; lines: a binarised one, run as lines at
   * its speed; comb: long, medium and short dotted runs with gaps between them (run starts and ends); gray: a
   * block of one gray (column + row value, %); picture: the tester's own image; fence: thin dotted vertical
   * lines a column value (mm) apart, every dot of which is reached by a jump of that length.
   */
  cellKind: 'comb' | 'dots' | 'fence' | 'gray' | 'lines' | 'picture';
  /** side of a cell, mm, where it is not the usual 6 */
  cellMm?: number;
  col: TestAxis;
  /** job settings this test is always exported with, whatever the record holds (a wait that takes another effect out of the picture) */
  devSettings?: Record<string, unknown>;
  /** values taken from the parameter sheet and given to every cell: the test cannot start without them */
  fixed?: Record<string, number>;
  /** space between cells, mm, where the default is too little (a trail has to end before the next cell) */
  gapMm?: number;
  row: TestAxis;
  /** the row axis is a job-wide setting no layer can carry: each row is exported and run as a job of its own */
  rowPerJob?: boolean;
}

const powerAxis = (key: string, values: number[]): TestAxis => ({ key, label: '功率', unit: '%', values });

/**
 * The grid each test starts from, per head. Provisional values: the CO2 dot grid brackets what the
 * dense-board tests used (80 us), the Mopa one what the stainless tests used (30-80 %, 100 us); the line
 * grids are spread around the galvo layer's default speed of 1000 mm/s.
 */
export const COUPON_SPECS: Record<string, Record<Head, CouponSpec>> = {
  '1-1': {
    GALVO_CO2: {
      cellKind: 'dots',
      col: powerAxis('power', [20, 30, 40, 50, 60, 70]),
      row: { key: 'dottingTime', label: '打點時間', unit: 'µs', values: [40, 60, 80, 100, 120] },
    },
    GALVO_MOPA: {
      cellKind: 'dots',
      col: powerAxis('power', [20, 30, 40, 50, 60, 80]),
      row: { key: 'dottingTime', label: '打點時間', unit: 'µs', values: [20, 50, 100, 150, 200] },
    },
  },
  '1-3': {
    GALVO_CO2: {
      cellKind: 'lines',
      col: powerAxis('linePower', [10, 20, 30, 40, 60, 80]),
      row: { key: 'speed', label: '速度', unit: 'mm/s', values: [250, 500, 1000, 2000, 4000] },
    },
    GALVO_MOPA: {
      cellKind: 'lines',
      col: powerAxis('linePower', [20, 30, 40, 50, 60, 80]),
      row: { key: 'speed', label: '速度', unit: 'mm/s', values: [250, 500, 1000, 2000, 4000] },
    },
  },
};

const round = (value: number): number => (value >= 10 ? Math.round(value) : Math.round(value * 10) / 10);

/**
 * The coupon of a test for a record: its starting grid, with whatever it takes over from tests already
 * answered. `missing` lists the parameters it still waits for.
 */
export const couponSpecFor = (
  record: { head: Head; parameters: Record<string, { value: number }> },
  testId: string,
): { missing: string[]; spec?: CouponSpec } => {
  const value = (key: string): number | undefined => record.parameters[key]?.value;
  const need = (keys: string[]): string[] => keys.filter((key) => value(key) === undefined);

  if (COUPON_SPECS[testId]) return { missing: [], spec: COUPON_SPECS[testId][record.head] };

  // frequency x pulse width at the power and dotting time 1-1 chose (Mopa only; a provisional spread
  // around the layer defaults of 25 kHz and 350 ns)
  if (testId === '1-2') {
    const missing = need(['power', 'dottingTime']);

    if (missing.length) return { missing };

    return {
      missing,
      spec: {
        cellKind: 'dots',
        col: { key: 'frequency', label: '頻率', unit: 'kHz', values: [20, 25, 40, 60, 80, 100] },
        fixed: { dottingTime: value('dottingTime')!, power: value('power')!, ...(value('dpi') !== undefined ? { dpi: value('dpi')! } : {}) },
        row: { key: 'pulseWidth', label: '脈寬', unit: 'ns', values: [100, 200, 350, 500] },
      },
    };
  }

  // resolution: a finer lattice puts more dots on the same area, so the dotting time is spread around the
  // chosen one rather than held
  if (testId === '1-4') {
    const missing = need(['power', 'dottingTime']);

    if (missing.length) return { missing };

    const fixed: Record<string, number> = { power: value('power')! };

    ['frequency', 'pulseWidth'].forEach((key) => {
      if (value(key) !== undefined) fixed[key] = value(key)!;
    });

    return {
      missing,
      spec: {
        cellKind: 'dots',
        col: { key: 'dpi', label: '解析度', unit: 'DPI', values: [250, 500, 1000] },
        fixed,
        row: {
          key: 'dottingTime',
          label: '打點時間',
          unit: 'µs',
          values: [0.5, 0.75, 1, 1.5, 2].map((k) => round(value('dottingTime')! * k)),
        },
      },
    };
  }

  // Laser off x on delay on dotted blocks, at the power and dotting time 1-1 chose: every dot pays the off
  // delay, and too short a one leaves a trail on the side the beam leaves a row by (test63: about 3 mm, gone
  // at 400). The cells stand 4 mm apart so that a trail ends before the next one. These are job settings, so
  // each cell carries its pair as a layer override (swiftray galvo-layer-overrides.h).
  if (testId === '2-1') {
    const missing = need(['power', 'dottingTime']);

    if (missing.length) return { missing };

    const fixed: Record<string, number> = { dottingTime: value('dottingTime')!, power: value('power')! };

    ['frequency', 'pulseWidth', 'dpi'].forEach((key) => {
      if (value(key) !== undefined) fixed[key] = value(key)!;
    });

    return {
      missing,
      spec: {
        cellKind: 'dots',
        col: { key: 'galvo_laser_off_delay', label: '關光延遲', unit: 'µs', values: [50, 100, 200, 300, 400] },
        fixed,
        gapMm: 4,
        row: { key: 'galvo_laser_on_delay', label: '開光延遲', unit: 'µs', values: [-680, -500, -300, -100] },
      },
    };
  }

  // every later test engraves dots at what 1-1 chose (a Mopa head also at what 1-2 chose, when it has), on the
  // lattice 1-4 chose -- its dotting time belongs to that resolution
  const dotBase = (): Record<string, number> => {
    const fixed: Record<string, number> = { dottingTime: value('dottingTime')!, power: value('power')! };

    ['frequency', 'pulseWidth', 'dpi'].forEach((key) => {
      if (value(key) !== undefined) fixed[key] = value(key)!;
    });

    return fixed;
  };
  const dotTests: Record<string, () => Omit<CouponSpec, 'fixed'> & { fixed?: Record<string, number> }> = {
    // Jump delay: what the card waits after a jump before it fires. Too short and the mirror is still moving
    // when the dot is fired, which smears it: a thin line of dots comes out lighter and less sharp (test102),
    // while a solid block hardly changes. So each cell is a fence of thin lines, the columns differing in how
    // far apart the lines stand -- the delay grows with the jump, from the shortest (the row axis) at no
    // distance to the longest at the limit. The delay is written once per job (firmware), so each row is a
    // job; the longest delay and the limit, job settings as well, stay as they are.
    '2-0': () => ({
      cellKind: 'fence',
      // 5 s after the gantry parks before the first dot, so that nothing the gantry still does is read as the
      // mirror's (the default is 150 ms)
      devSettings: { galvo_block_start_delay: 5000 },
      col: { key: 'lineGap', label: '線距（圖樣，不是參數）', unit: 'mm', values: [0.2, 0.5, 1, 2, 4] },
      row: { key: 'galvo_jump_delay_min', label: '跳躍延遲（最短）', unit: 'µs', values: [20, 50, 100, 200] },
      rowPerJob: true,
    }),
    // Start compensation: how much of the table's debt is made up (0 = none) x the most a run can owe.
    '2-2': () => ({
      cellKind: 'comb',
      col: { key: 'galvo_start_comp_gain_scale', label: '起點補償量', unit: '倍', values: [0, 0.5, 1, 1.5, 2] },
      fixed: { galvo_start_comp: 1 },
      row: { key: 'galvo_start_comp_max', label: '欠量上限', unit: 'µs', values: [300, 400, 480, 600] },
    }),
    // Run ends: dots a long run only visits at its end x how long a short run waits on its last dot.
    '2-3': () => ({
      cellKind: 'comb',
      col: { key: 'galvo_end_skip_dots', label: '長段結尾略過', unit: '顆', values: [0, 1, 2, 3, 4, 6] },
      row: { key: 'galvo_short_run_off_factor', label: '短段關光等待倍數', unit: '倍', values: [0, 2.5, 5, 7.5] },
    }),
    // Gray ladder: a cell's gray is its column value + its row value, 5 % to 100 %.
    '3-1': () => ({
      cellKind: 'gray',
      col: { key: 'tone', label: '灰度', unit: '%', values: [5, 10, 20, 30, 40, 50] },
      row: { key: 'toneBase', label: '加上', unit: '%', values: [0, 50] },
    }),
    // Acceptance: one picture of the tester's, with everything the record chose.
    '5-1': () => ({
      cellKind: 'picture',
      cellMm: 50,
      col: { key: 'picture', label: '圖片', unit: '', values: [1] },
      row: { key: 'pictureRow', label: '圖片', unit: '', values: [1] },
    }),
  };

  if (dotTests[testId]) {
    const missing = need(['power', 'dottingTime']);

    if (missing.length) return { missing };

    const spec = dotTests[testId]();

    return { missing, spec: { ...spec, fixed: { ...dotBase(), ...spec.fixed } } };
  }

  return { missing: [] };
};

/** @deprecated the dot grid of test 1-1; kept for the specs written against it */
export const DOT_GRID_AXES: Record<Head, { col: TestAxis; row: TestAxis }> = {
  GALVO_CO2: COUPON_SPECS['1-1'].GALVO_CO2,
  GALVO_MOPA: COUPON_SPECS['1-1'].GALVO_MOPA,
};

export const REJECT_REASONS = ['太淡', '太焦', '不均', '有拖尾', '其他'] as const;
