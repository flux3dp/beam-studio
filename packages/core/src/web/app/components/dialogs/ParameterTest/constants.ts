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
  /** how the two answers of a pass / fail test read, where it is not "can be delivered" */
  passLabels?: [string, string];
  /** not a goal of its own: holds no later stage back; a test that needs its values still waits for them */
  optional?: boolean;
  /** what the test writes into the parameter sheet */
  outputs: string[];
  stage: 0 | 1 | 2 | 3 | 4 | 5;
}

export const STAGE_NAMES = ['前置', '圖層', '進階', '色階', '拼接', '驗收'] as const;

const BOTH: Head[] = ['GALVO_CO2', 'GALVO_MOPA'];

export const TESTS: TestDefinition[] = [
  // four frames of one tile each, side by side, each engraved from a park of its own: where two of them share
  // an edge, the edge is drawn twice. The field uniformity check that used to be 0-2 is part of it: a block in
  // every corner of every frame, so that four different corners of the lens meet where the frames do.
  {
    available: true,
    heads: BOTH,
    hint: '四個方框各由一次停靠打出，相鄰的邊由兩次停靠各打一次。看共用的邊：是一條線＝對位正確；變粗、變成雙線、一端合一端開（歪斜或梯形）、中間合兩端開（桶形）＝不通過，請在備註寫是哪一條邊、怎麼開。再看四個方框交會處的四個小方塊（各來自場鏡的一個角落）和方框外側角落的方塊：深淺明顯不同也算不通過，備註寫是哪一塊。',
    id: '0-1',
    judge: 'pass',
    name: '畸變與場鏡均勻性檢查片',
    // holds nothing back: a record that is already under way goes on; the seam tests are what need it
    optional: true,
    outputs: [],
    passLabels: ['通過', '不通過（勾選原因、寫備註；會交給負責人覆核）'],
    stage: 0,
  },
  { available: true, heads: BOTH, id: '1-1', name: '點陣：功率 × 打點時間', outputs: ['power', 'dottingTime'], stage: 1 },
  { available: true, heads: ['GALVO_MOPA'], id: '1-2', name: '頻率 × 脈寬', outputs: ['frequency', 'pulseWidth'], stage: 1 },
  { available: true, heads: BOTH, id: '1-3', name: '線：功率 × 速度', optional: true, outputs: ['linePower', 'speed'], stage: 1 },
  { available: true, heads: BOTH, id: '1-4', name: '解析度 × 打點時間', outputs: ['dpi', 'dottingTime'], stage: 1 },
  // job-wide and applied once at job start: no layer override can vary it, so it needs one job per candidate
  {
    available: true,
    heads: BOTH,
    hint: '每格是一排細直線，各欄的線距不同；一整列當成一個選項。以最下面一列（延遲最長）為基準，往上找「每一欄的線看起來都還和基準一樣」的最上面一列。延遲太短時線會怎麼變，目前只有 CO₂ 的記錄（test102：線變淡），而且當時的原因不是鏡片沒停穩（test103）；MOPA 沒有測過，看到什麼請寫在備註。',
    id: '2-0',
    judge: 'row',
    name: '跳躍延遲（每一列一份工作）',
    outputs: ['galvo_jump_delay_min'],
    stage: 2,
  },
  // how long the gantry needs after it parks before the first dot: on 2-0's pattern, at the jump delay 2-0 chose
  {
    available: true,
    heads: BOTH,
    hint: '每一格都是龍門停靠一次後才打的；一整列當成一個選項。看每格最先打的那幾排（格子上緣）：等待不夠時，龍門還沒停穩，上緣的線會歪、變粗或和下面的排錯開。以最下面一列（等待最長）為基準，往上找上緣看起來還一樣的最上面一列。',
    id: '2-1',
    judge: 'row',
    name: '停靠後等待',
    outputs: ['galvo_block_start_delay'],
    stage: 2,
  },
  {
    available: true,
    heads: BOTH,
    hint: '每格上方是兩條寬直條（4 mm，後面各有 4、8 mm 的空白）和兩條窄直條（1 mm），下方一行小字。看寬直條後面的空白：單向掃時，拖尾出現在光束離開直條的那一側（左到右是直條右邊，右到左是左邊）；選空白乾淨、直條顏色又沒有變淡的格子。來回掃時空白兩側都會有。',
    id: '2-2',
    name: '關光 × 開光延遲（拖尾）',
    outputs: ['galvo_laser_off_delay', 'galvo_laser_on_delay'],
    stage: 2,
  },
  {
    available: true,
    heads: ['GALVO_CO2'],
    hint: '看每個字的第一筆和直條被光束抵達的那一側（左到右時是左邊，右到左時是右邊）：補償不夠時字的開頭缺、直條那一側是淡的緩坡；補過頭時開頭過黑。選字完整、直條抵達側整齊又不過黑的格子。',
    id: '2-3',
    name: '起點補償：補償量 × 欠量上限',
    outputs: ['galvo_start_comp_gain_scale', 'galvo_start_comp_max'],
    stage: 2,
  },
  {
    available: true,
    heads: ['GALVO_CO2'],
    hint: '「長段結尾略過」只作用在寬直條（一排 20 顆點以上），「短段關光等待」只作用在窄直條和字。各列之間比寬直條被光束離開的那一側（左到右時是右邊）：處理不夠時有一道深溝或往外的淡痕，處理過頭時直條變窄。兩欄之間比窄直條和字：等待不夠時有淡痕，過頭時筆畫變細或消失。解析度低於 500 DPI 時寬直條一排不到 20 顆，這張就分不出長段。',
    id: '2-4',
    name: '結尾處理：長段略過 × 短段停留',
    outputs: ['galvo_end_skip_dots', 'galvo_short_run_off_factor'],
    stage: 2,
  },
  // tuning rather than a prerequisite: without it the tone stays 0 / 1 / linear (TONE_DEFAULTS)
  {
    available: true,
    heads: BOTH,
    hint: '12 格由淺到深，每一格的灰度寫在格子上。它是兩列排成的一條階梯：格子的灰度＝橫軸的值＋那一列「再加深」的值，所以第 1 列是 5～50 %，第 2 列接著是 55～100 %。',
    id: '3-1',
    judge: 'ladder',
    name: '灰階階梯與色階曲線',
    optional: true,
    outputs: ['galvo_tone_min', 'galvo_tone_max'],
    stage: 3,
  },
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
  galvo_block_start_delay: { label: '停靠後等待', unit: 'ms' },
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
  oneWayEngraving: { label: '單向雕刻（1＝單向）', unit: '' },
  oneWayEngravingReverse: { label: '反向（1＝右到左）', unit: '' },
  power: { label: '功率（點陣）', unit: '%' },
  pulseWidth: { label: '脈寬', unit: 'ns' },
  speed: { label: '速度', unit: 'mm/s' },
};

export interface CouponSpec {
  /**
   * dots: a dithered black block, dotted at the layer's dotting time; lines: a binarised one, run as lines at
   * its speed; strip: two wide and two narrow bars of 40 % gray with blanks between them and a line of small text
   * below (the layout of test63 / test115: what a trail, a weak run start and a run end show on); gray: a
   * block of one gray (column + row value, %); picture: the tester's own image; fence: thin dotted vertical
   * lines a column value (mm) apart, every dot of which is reached by a jump of that length; frames: four
   * tile-sized outlines side by side with a block in each corner, the coupon as large as two tiles (its size
   * follows the lens, so `cellMm` is set when the machine's settings are known).
   */
  cellKind: 'dots' | 'fence' | 'frames' | 'gray' | 'lines' | 'picture' | 'strip';
  /** height of a cell, mm, where it is not as high as wide */
  cellHeightMm?: number;
  /** side of a cell, mm, where it is not the usual 6 */
  cellMm?: number;
  col: TestAxis;
  /** the tester picks whether rows are swept one way or alternately (one way shows which side an effect is on) */
  direction?: boolean;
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

/** The gantry's step between two parks for a field lens, mm: what the exporter tiles with (swiftray get_galvo_block_size). */
export const tileForField = (fieldMm: number): number => ({ 70: 60, 90: 80, 110: 100 })[fieldMm] ?? Math.max(10, fieldMm - 10);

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

  // The alignment check comes before any line setting has been measured: the tester gives the power and the
  // speed the frames are drawn with (one value each), starting from what the labels use.
  if (testId === '0-1') {
    return {
      missing: [],
      spec: {
        cellKind: 'frames',
        cellMm: 2 * tileForField(110),
        col: { key: 'linePower', label: '功率（線）', unit: '%', values: [15] },
        row: { key: 'speed', label: '速度', unit: 'mm/s', values: [1000] },
      },
    };
  }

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
    // The wait after a park, on 2-0's fences: every cell is a park of its own, so each row shows what the first
    // rows of dots look like that long after the gantry stopped. The wait is a block's, which a layer can set.
    '2-1': () => ({
      cellKind: 'fence',
      col: { key: 'lineGap', label: '線距（圖樣，不是參數）', unit: 'mm', values: [0.2, 0.5, 1, 2, 4] },
      row: { key: 'galvo_block_start_delay', label: '停靠後等待', unit: 'ms', values: [0, 50, 150, 500, 2000] },
    }),
    // The three tests below (2-2 to 2-4) share one cell: test63's bars and blanks with test115's line of small text under
    // them, 25 x 7 mm. Swept one way (the layer's One Way Engraving, with Reverse Direction for right to left),
    // an effect shows on one side only:
    // a trail after the bar the beam leaves, a weak start where it arrives.
    // Laser off x on delay (test63): too short an off delay leaves a trail in the blanks, on the side the beam
    // leaves a bar by (about 3 mm at 200, gone at 400 on dense board); the on delay showed no effect there.
    '2-2': () => ({
      cellHeightMm: 7,
      cellKind: 'strip',
      cellMm: 25,
      col: { key: 'galvo_laser_on_delay', label: '開光延遲', unit: 'µs', values: [-680, 0] },
      direction: true,
      row: { key: 'galvo_laser_off_delay', label: '關光延遲', unit: 'µs', values: [100, 200, 300, 400] },
    }),
    // Start compensation (test112 / 114 / 115): how much of the table's debt is made up (0 = none) x the most a
    // run can owe. A weak start eats the first letter of each word and the side of a bar the beam arrives at.
    '2-3': () => ({
      cellHeightMm: 7,
      cellKind: 'strip',
      cellMm: 25,
      col: { key: 'galvo_start_comp_max', label: '欠量上限', unit: 'µs', values: [480, 600] },
      direction: true,
      fixed: { galvo_start_comp: 1 },
      row: { key: 'galvo_start_comp_gain_scale', label: '起點補償量', unit: '倍', values: [0, 0.5, 1, 1.5, 2] },
    }),
    // Run ends (test113 / 114 / 118): dots a long run only visits at its end x how long a short run waits on
    // its last dot. Too little leaves a groove or a trail where the beam leaves a bar; too much thins the text.
    '2-4': () => ({
      cellHeightMm: 7,
      cellKind: 'strip',
      cellMm: 25,
      col: { key: 'galvo_short_run_off_factor', label: '短段關光等待倍數', unit: '倍', values: [0, 5] },
      direction: true,
      row: { key: 'galvo_end_skip_dots', label: '長段結尾略過', unit: '顆', values: [0, 2, 3, 4, 6] },
    }),
    // Gray ladder: a cell's gray is its column value + its row value, 5 % to 100 %.
    '3-1': () => ({
      cellKind: 'gray',
      col: { key: 'tone', label: '灰度', unit: '%', values: [5, 10, 20, 30, 40, 50] },
      row: { key: 'toneBase', label: '這一列再加深', unit: '%', values: [0, 50] },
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
    // the wait after a park is read at the jump delay 2-0 chose
    const missing = need(testId === '2-1' ? ['power', 'dottingTime', 'galvo_jump_delay_min'] : ['power', 'dottingTime']);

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
