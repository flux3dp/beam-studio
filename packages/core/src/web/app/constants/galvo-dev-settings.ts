/**
 * Developer overrides for the HEXA II galvo path.
 *
 * Every key here is read by swiftray's fcode exporter (ToolpathExporterFcode::parseParam)
 * and only when the machine is `fhx2galvo`. Nothing here is a user-facing setting: they exist
 * so the values can be swept on a real machine without a rebuild, and the panel that edits
 * them is behind the dev flag.
 *
 * The defaults are swiftray's own. They are recorded here to show in the panel, never sent:
 * an override the user has not touched stays absent from the payload, so the exporter applies
 * its own default and the two cannot drift apart into a silent disagreement.
 */

export type GalvoBlendProfile = 'granular' | 'linear' | 'simple' | 'super-granular';
/**
 * laser-phy-simulator's own strategy ids (GeneratorStrategyId), less the ones
 * swiftray does not implement: exp-001 through exp-004. Naming one settles the
 * whole seam, so a strategy proved out in the simulator is reproduced by its
 * own name rather than by rebuilding the combination it stands for.
 */
export type GalvoStrategy =
  | 'dot-blend-line-core'
  /** Not the simulator's: K passes per stop and wandering seams (swiftray GalvoKpassSeams). */
  | 'dot-kpass-walk'
  | 'dot-overlap-blend'
  | 'line-baseline'
  | 'line-overlap-checkerboard'
  | 'line-overlap-pwm'
  | 'line-overlap-scanlines'
  | 'line-overlap-segments'
  | 'line-report-optimized';

/** The simulator's overlap line strategies, by the names it uses for them. */
export type GalvoRunEmission = 'overlap-checkerboard' | 'overlap-pwm' | 'overlap-scanlines' | 'overlap-segments';

export type GalvoDither = 'blue-noise' | 'fs';

export interface GalvoDevConfig {
  /** How far short of a park the gantry goes first on each axis, mm, so it arrives moving +. 0 skips the axis. */
  galvo_backlash_x: number;
  galvo_backlash_y: number;
  /** Dots of a row further apart than this are two runs, mm; also the blank the legacy wait looks for. */
  galvo_blank_jump_min: number;
  /** Legacy: how long the beam waits on a dot before a jump across that much blank, us. 0 (the default) is off. */
  galvo_blank_jump_wait: number;
  /** Gantry stop spacing [width, height] in mm. Must be a whole number of full steps. */
  galvo_block: [number, number];
  /** Wait after the gantry parks, before the first list of the block marks, ms. */
  galvo_block_start_delay: number;
  /** Path a debug image of the block layout is written to. Empty disables it. */
  galvo_debug_image: string;
  /** How a gradient image becomes dots. */
  galvo_dither: GalvoDither;
  /** Side of the square a dithered image's dots change owner in across the band, mm. 0 is per dot. */
  galvo_dot_blend_grain: number;
  /** Two-pass seam: runs for the core, blended dots for the band. */
  galvo_dot_blend_line_core: boolean;
  /** Width of the band a dithered image fades across, mm. 0 hard-seams the dots. */
  galvo_dot_blend_overlap: number;
  /** How the dots' density falls off across their band. */
  galvo_dot_blend_profile: GalvoBlendProfile;
  /** Whole-image dot jitter, mm per axis: bsl moves every packed dot by its own offset (SET_DOT_JITTER). 0 is off. */
  galvo_dot_jitter: number;
  /**
   * A run of at least `galvo_end_skip_min_run` dots visits its last this-many dots without firing:
   * the tube's afterglow marks them. 0 switches it off.
   */
  galvo_end_skip_dots: number;
  galvo_end_skip_min_run: number;
  /** How long the beam stands on each of those visited dots, us (80 by default). 0 is the dot's own dwell. */
  galvo_end_skip_visit: number;
  /** K-pass walk: horizontal seams follow the cheapest path through the picture, up to _range mm from their line. */
  galvo_hseam_min_cost: boolean;
  /**
   * K-pass walk: total width of a band around every cut of a horizontal seam, mm, in which a dot
   * goes to the tile above or below at random (curve: galvo_dot_blend_profile). 0 is the plain cut.
   */
  galvo_hseam_blend: number;
  galvo_hseam_min_cost_range: number;
  /** K-pass walk: range and per-pass spread of the horizontal seams, mm. */
  galvo_hseam_spread: number;
  galvo_hseam_walk: number;
  /**
   * The card's jump delay, us: what it waits after every jump, growing from min to max as the jump
   * grows to `limit` mm. Paid by every dot. Written to the job's GALVO_OPTICS for the firmware.
   */
  galvo_jump_delay_limit: number;
  galvo_jump_delay_max: number;
  galvo_jump_delay_min: number;
  /** Galvo jump speed, mm/s. */
  galvo_jump_speed: number;
  /** Laser off delay, us. */
  galvo_laser_off_delay: number;
  /** Laser on delay, us. Negative fires the laser before the move. */
  galvo_laser_on_delay: number;
  /** How a run crosses a seam. */
  galvo_line_blend_emission: GalvoRunEmission;
  /** Width of the band a run's ownership is divided across, mm. 0 hard-seams the runs. */
  galvo_line_blend_overlap: number;
  /** How a run's share falls off across its band. */
  galvo_line_blend_profile: GalvoBlendProfile;
  /** Length of one ownership stretch along a scan line, mm. */
  galvo_line_blend_segment: number;
  /** Wait after a list's last dot before the list ends, us. 0 switches it off. */
  galvo_list_end_wait: number;
  /** Command cap per galvo list. 0 means no cap. */
  /**
   * Developer aid: every tile of a stitched raster first marks the seams it borders with short ticks
   * outside the content -- on the lattice line, and on the K-pass blend band's edges.
   */
  galvo_mark_seams: boolean;
  galvo_max_list_commands: number;
  /** ENABLE_LASER's MO delay, us: how long the card waits after switching the laser on, once per block. */
  galvo_mo_delay: number;
  /**
   * opcode 12's second parameter on a Mopa layer, us (0 by default). Not the Mopa pulse width, which is
   * the layer's own setting (ns, third parameter). Ignored on a CO2 head, which derives it from power.
   */
  galvo_mopa_pulse_length: number;
  /** K-pass walk: one letter per pass, cycled. U runs a pass bottom to top, D top to bottom. */
  galvo_pass_directions: string;
  /** K-pass walk: pause between two passes of a stop, s. */
  galvo_pass_pause: number;
  /** K-pass walk: passes per stop. */
  galvo_passes: number;
  /**
   * The simulator's processDot block: what the hybrid lays its band dots with, as against
   * what engraved the cores they stitch between. Every one falls back to the layer's own
   * setting, so naming none of them leaves the band where it was.
   */
  galvo_process_dot_jump_speed: number;
  galvo_process_dot_laser_off_delay: number;
  galvo_process_dot_laser_on_delay: number;
  galvo_process_dot_pitch: number;
  galvo_process_dot_power: number;
  galvo_process_dot_pulse_on_time: number;
  galvo_process_dot_pulse_period: number;
  /** Scanner mark delay, us. */
  galvo_scanner_mark_delay: number;
  /** Scanner polygon delay, us. */
  galvo_scanner_polygon_delay: number;
  /** K-pass walk: vertical seams follow the cheapest path through the picture instead of a plain walk. */
  galvo_seam_min_cost: boolean;
  /** K-pass walk: length of seam over which the walk turns once, mm. */
  galvo_seam_walk_length: number;
  /**
   * A run shorter than `galvo_end_skip_min_run` holds on its last dot until the gate has been closed this many
   * dot dwells in all (the laser off delay included) before the beam leaves. 0 switches it off.
   */
  galvo_short_run_off_factor: number;
  /** Send the standby (pre-ionization) train. CO2 only; a Mopa layer skips it regardless. */
  galvo_standby: boolean;
  /** Standby period, us. */
  galvo_standby_period: number;
  /** Standby width, us. Rounded to a whole microsecond, floored at 1. */
  galvo_standby_width: number;
  /** Fire the laser-on time a run is owed after an idle stretch on the run's own first dots, before the run. */
  galvo_start_comp: boolean;
  /** Laser-on time owed (us) after each idle time of `galvo_start_comp_idle` (ms): two comma lists of one length. */
  galvo_start_comp_gain: string;
  galvo_start_comp_idle: string;
  /** The most that can be owed, us; also what the first run of a list owes. */
  galvo_start_comp_max: number;
  /** One of the simulator's strategy ids, or the K-pass walk; settles the whole seam at once. */
  galvo_strategy: GalvoStrategy;
  /** A gradient image's pixels at or above this (0 black .. 255 white) are cleared before the remap. */
  galvo_threshold: number;
  /** Pause before every park that has work but the first, s. */
  galvo_tile_pause: number;
  /**
   * Grey -> dot density for a gradient image, as 'grey:density' points joined by commas (grey 0..255 ascending,
   * linear between points). 'linear' is density = darkness. Applied after the threshold, before min / max.
   */
  galvo_tone_curve: string;
  /**
   * Where a gradient image's tone lands as dot density: darkness t (0 white .. 1 black) becomes
   * min + (max - min) x t before dithering, white staying white. 0 / 1 leave the tone alone.
   */
  galvo_tone_max: number;
  galvo_tone_min: number;
  /** Gantry travel speed while a galvo layer is running, mm/min. */
  galvo_ts: number;
  /** K-pass walk: range and per-pass spread of the vertical seams, mm. */
  /** K-pass walk: the same band around every cut of a vertical seam, left or right, mm. */
  galvo_vseam_blend: number;
  galvo_vseam_spread: number;
  galvo_vseam_walk: number;
}

export type GalvoDevConfigKey = keyof GalvoDevConfig;

export type GalvoDevSettingGroup = 'blend' | 'dots' | 'prologue' | 'raster' | 'readOnly' | 'split' | 'travel';

export const GALVO_DEV_SETTING_GROUPS: Array<{ description: string; key: GalvoDevSettingGroup; title: string }> = [
  // First, because everything below is read against it: the same override means something
  // different under a different lens or a different module offset.
  {
    description: '正常使用時由別處設定，這裡只是顯示目前生效的值。',
    key: 'readOnly',
    title: '目前生效',
  },
  // Second, because it decides the canvas boundary everything else is laid out inside.
  {
    description:
      '龍門實際走得到的範圍。停泊在機器上的模組頭會限制龍門，所以有沒有裝 Mopa 是兩組不同的值，' +
      '與這份工作用不用得到那顆頭無關。畫布上超出這個範圍的部分會被畫成邊界外。' +
      '開發期間的臨時設定：正式版會直接用一組固定的安全值，這一整組會移除。',
    key: 'travel',
    title: '移動範圍',
  },
  {
    description: '龍門會停在哪些位置，以及圖案如何分配給這些停位。',
    key: 'split',
    title: '分塊',
  },
  {
    description:
      '只作用在漸層點陣圖，依序是：① 二值化門檻——原圖值大於等於門檻的像素清成白色；' +
      '② 色調重新對應——剩下的像素先依色階曲線換成密度（MOPA 圖層固定用線性），再依密度上下限重新對應；③ dither。' +
      '門檻必須在色調重新對應之前：密度下限大於 0 時，接近白色的雜點會先被抬成看得見的點，之後就清不掉了。' +
      '全幅抖動不在這個流程裡：它是機器展開點資料時才加上的偏移，檔案裡的點不變。',
    key: 'raster',
    title: '點陣圖處理',
  },
  {
    description:
      '雷射管停止出光一小段時間後，下一段的前幾顆點打不出來（起點較弱）；關閉後還有餘光，會讓段尾變深或拖出淡痕（結尾殘餘）。' +
      '這一區的預設值就是測試（test112～122，80 µs、密集板）用的值，也就是預設會處理；其他打點時間該填的值寫在各欄的說明裡。' +
      '換打點時間、換跳躍延遲或換材料都要重新量。' +
      '只作用在 CO₂ 圖層：MOPA 圖層不套用起點補償、結尾略過、短段停留與 list 結尾等待，填了也沒有作用' +
      '（這些值是在 CO₂ 玻璃管上量的；MOPA 是否需要尚未測過）。「空白跳躍前等待」例外，MOPA 圖層也會生效。',
    key: 'dots',
    title: '起點與結尾',
  },
  {
    description:
      '相鄰兩個區塊交界處的處理方式，由拼接策略決定。這一區只顯示目前策略用得到的欄位；' +
      '被隱藏的欄位即使之前填過值也不會送出，切回原本的策略時值還在。',
    key: 'blend',
    title: '接縫',
  },
  {
    description:
      '每個振鏡 list 的開頭都會重送一次，因為每個 list 都必須自足（HX2_GALVO_PROTOCOL.md 19.3）。' +
      '雕刻速度、功率、脈衝週期與 Mopa 的脈衝寬度來自圖層設定，不在這裡。' +
      '兩個例外：開雷射等待（MO delay）只在每個區塊的第一個 list 送一次（趟與趟之間有停頓時，停頓後的 list 會再送）；' +
      '跳躍延遲不在 list 裡，而是寫進工作的 metadata，由機器在工作開始時套用一次。',
    key: 'prologue',
    title: 'List 前置指令',
  },
];

type BaseField = {
  /** swiftray's own default, shown as the placeholder. Never sent. */
  default: [number, number] | boolean | number | string;
  group: GalvoDevSettingGroup;
  key: GalvoDevConfigKey;
  label: string;
  /**
   * The strategies that read this field; '' is "none named". Absent means every one. A field
   * is shown, and sent, only under a strategy that reads it: an override left over from another
   * strategy would otherwise quietly change the one in use.
   */
  strategies?: ReadonlyArray<'' | GalvoStrategy>;
  /** What this does, and what the options mean. Shown on hover. */
  tooltip: string;
  unit?: string;
};

const KW = ['dot-kpass-walk'] as const;
/** Everything that fades dots across a band: every strategy but the K-pass walk. */
const DOT_BAND = [
  '',
  'line-baseline',
  'line-report-optimized',
  'line-overlap-checkerboard',
  'line-overlap-segments',
  'line-overlap-scanlines',
  'line-overlap-pwm',
  'dot-overlap-blend',
  'dot-blend-line-core',
] as const;
const LINE_BAND = [
  '',
  'line-overlap-checkerboard',
  'line-overlap-segments',
  'line-overlap-scanlines',
  'line-overlap-pwm',
  'dot-overlap-blend',
] as const;
const LINE_TEETH = ['', 'line-overlap-checkerboard', 'line-overlap-segments', 'dot-overlap-blend'] as const;
const DOT_CORE = ['dot-blend-line-core'] as const;

export type GalvoDevSettingField = BaseField &
  (
    | { kind: 'boolean' }
    | { kind: 'number'; max?: number; min?: number; step?: number }
    | { kind: 'pair'; step?: number }
    | { kind: 'select'; options: Array<{ label: string; value: string }> }
    | { kind: 'text' }
  );

export const GALVO_DEV_SETTING_FIELDS: GalvoDevSettingField[] = [
  // --- splitting ---------------------------------------------------------
  {
    default: [100, 100],
    group: 'split',
    key: 'galvo_block',
    kind: 'pair',
    label: '區塊大小',
    step: 0.0001,
    tooltip:
      '龍門每次移動的距離，也就是每個區塊負責的範圍。硬體只能停在整數倍的 full step 上，' +
      '所以每種場鏡與平台各有一組值，不能隨便填。留空時 swiftray 依場鏡決定：' +
      '110 mm 用 100 x 100，90 mm（僅 Mopa）用 80 x 80，70 mm 用 60 x 60。',
    unit: 'mm',
  },
  {
    default: 6000,
    group: 'split',
    key: 'galvo_ts',
    kind: 'number',
    label: '龍門移動速度',
    min: 1,
    tooltip: '區塊之間移動龍門的速度。比一般圖層（7500）慢，因為振鏡模組較重。一般雷射圖層仍使用自己的移動速度。',
    unit: 'mm/min',
  },
  {
    default: 5,
    group: 'split',
    key: 'galvo_backlash_x',
    kind: 'number',
    label: 'X backlash 距離',
    min: 0,
    step: 0.5,
    tooltip:
      '龍門要往 −X 方向走到一個停位時，先退到停位左邊這麼遠，再往右進場，讓每個停位都是 +X 方向到位。' +
      '從上一個停位往右走（同一排由左到右）本來就是 +X 到位，不退；工作的第一個停位、或中間換過模組之後，一律先退。' +
      '填 0 則 X 不處理。沒有覆寫時跟著場鏡校正面板的「修正 backlash」開關：開是 5，關是 0。' +
      '進場點不會貼到行程左端（離 1 mm），貼到底龍門會回彈。',
    unit: 'mm',
  },
  {
    default: 5,
    group: 'split',
    key: 'galvo_backlash_y',
    kind: 'number',
    label: 'Y backlash 距離',
    min: 0,
    step: 0.5,
    tooltip:
      '同上的 Y：要往 −Y 方向走到停位時，先退到停位上方這麼遠，先走 +Y、再走 +X 進場；Y 不變或往下一排（+Y）時不退。填 0 則 Y 不處理。' +
      '沒有覆寫時同樣跟著「修正 backlash」開關：開是 5，關是 0。',
    unit: 'mm',
  },
  {
    default: 150,
    group: 'split',
    key: 'galvo_block_start_delay',
    kind: 'number',
    label: '停靠後等待',
    min: 0,
    tooltip:
      '龍門停好之後、該停位第一個 list 開始打之前的等待。可能解決區塊第一個 list 不出光或偏弱' +
      '（test8：50 ms 已見效）；也給龍門停下後的殘留晃動時間消退（test61bm 直線不直，待確認）。填 0 則不等。',
    unit: 'ms',
  },
  {
    default: 0,
    group: 'split',
    key: 'galvo_tile_pause',
    kind: 'number',
    label: 'tile 之間停頓',
    min: 0,
    step: 0.5,
    tooltip:
      '除了第一個之外，每個有內容的停位開打前先停這麼久。主要目的是讓抽風把煙排掉；測試時用 5 秒。' +
      '停頓會讓雷射管和板材多冷卻一些，副作用是顏色略有變化，所以比較顏色時兩份工作的停頓要相同。',
    unit: 's',
  },
  {
    default: 10000,
    group: 'split',
    key: 'galvo_max_list_commands',
    kind: 'number',
    label: '單一 list 指令上限',
    min: 0,
    tooltip: '振鏡 list 累積到這麼多指令就切一個新的。0 表示不限制。',
  },
  {
    default: '',
    group: 'split',
    key: 'galvo_debug_image',
    kind: 'text',
    label: 'Debug 圖輸出路徑',
    tooltip:
      '執行 swiftray 那台電腦上的路徑前綴，例如 /tmp/galvo。填了之後每次匯出都會在那裡畫一張分塊示意圖' +
      '（<前綴>-layerN.png）：龍門停位是點，該停位的場鏡可達範圍是填色方塊，實際負責雕的格子是外框。' +
      '每張漸層點陣圖也會存四個階段：原圖、門檻後、密度 remap 後、dither 後' +
      '（<前綴>-layerN-bitmapK-1-source / 2-threshold / 3-remapped / 4-dithered.png）。' +
      '拼接策略是「K 趟＋漫步」而且分成多塊時，另有一張 <前綴>-layerN-seams.png：' +
      '每條縫各趟的切點疊在 dither 後的圖上（一趟一色），右側是中央縫交叉 24 mm 的局部。' +
      '留空就不輸出。',
  },
  {
    default: false,
    group: 'split',
    key: 'galvo_mark_seams',
    kind: 'boolean',
    label: '標記接縫處',
    tooltip:
      '方便在成品上找到接縫：每個區塊開打前，先在圖案外框外 1 mm、每條縫的兩端各打一小段刻線。' +
      '長的（3 mm）是區塊的分界線；K 趟＋漫步開了隨機混合帶時，另外在帶子兩側邊界各打一段短的（1.5 mm）。' +
      '刻線標的是名義位置，實際的切點會隨漫步或最小成本路徑偏移。刻線用和點陣相同的打點時間，' +
      '不套用全幅抖動（打完刻線才開啟）；只在有多個區塊時打，超出場鏡的刻線會略過。',
  },

  // --- gradient image processing -----------------------------------------
  {
    default: 255,
    group: 'raster',
    key: 'galvo_threshold',
    kind: 'number',
    label: '二值化門檻',
    max: 255,
    min: 1,
    tooltip:
      '漸層圖上，值大於等於這個門檻的像素（0 黑到 255 白）先清成白色，不出點。' +
      '用來清掉接近白色的雜點，而不必把整張圖改成非漸層。255 表示不處理；1 表示只留純黑。',
  },

  // --- seam blending -----------------------------------------------------
  // --- run start and end --------------------------------------------------
  {
    default: true,
    group: 'dots',
    key: 'galvo_start_comp',
    kind: 'boolean',
    label: '起點補償',
    tooltip:
      '每一段（同一列中相連的點）開始前，依這一段之前沒出光的時間算出「欠的出光時間」，先在這一段自己的前幾顆點上補打' +
      '（來回走、停在起點旁），再正常打。欠的量會累積：每打一發扣掉一發的打點時間，沒補完的帶到下一段。' +
      '補的發數＝欠的時間 ÷ 打點時間，無條件進位。',
  },
  {
    default: '0.9,1.4,2.4,5.4,20',
    group: 'dots',
    key: 'galvo_start_comp_idle',
    kind: 'text',
    label: '補償表：空檔',
    tooltip:
      '空檔時間的清單，逗號分隔、由小到大，和下一欄一一對應。空檔＝上一發結束到這一段第一顆之間沒出光的時間' +
      '（跳躍移動＋跳躍延遲＋關光延遲＋等待）。比第一個值短的空檔不欠；兩個值之間線性內插；比最後一個值長就用最後一個。' +
      '40 µs 要把短空檔也列進來，例如 0.3,0.9,1.4,2.4,5.4,20。',
    unit: 'ms',
  },
  {
    default: '0,240,320,400,400',
    group: 'dots',
    key: 'galvo_start_comp_gain',
    kind: 'text',
    label: '補償表：欠的出光時間',
    tooltip:
      '對應上一欄每個空檔新增的欠量。預設是 80 µs 量到的（test114）。60 µs 用 0,200,280,380,400（內插，未實測）；' +
      '40 µs 配上面的短空檔清單用 40,80,160,240,360,400（test112、121）。補太多行首會變黑。',
    unit: 'us',
  },
  {
    default: 480,
    group: 'dots',
    key: 'galvo_start_comp_max',
    kind: 'number',
    label: '欠量上限',
    max: 65535,
    min: 0,
    tooltip:
      '累積的欠量不超過這個值；每個 list 的第一段直接欠這麼多（list 開頭是冷的）。80 µs 用 480、60 µs 用 440、40 µs 用 400。',
    unit: 'us',
  },
  {
    default: 3,
    group: 'dots',
    key: 'galvo_end_skip_dots',
    kind: 'number',
    label: '長段結尾：只走不打的點數',
    max: 20,
    min: 0,
    step: 1,
    tooltip:
      '夠長的段，最後這幾顆只移動、不出光（停留時間見下一欄），讓餘光去打它們，消掉關光側的深溝。' +
      '預設 3 是 80 µs 測試用的值（test118）；60 µs 的 2、40 µs 的 0 是推定值。0 則不處理。',
  },
  {
    default: 80,
    group: 'dots',
    key: 'galvo_end_skip_visit',
    kind: 'number',
    label: '只走不打的停留時間',
    max: 65535,
    min: 0,
    tooltip:
      '光束在每顆「只走不打」的點上停多久（控制卡另外會加上跳躍延遲）。預設 80 是 test132 用的值（80 µs 的點）；' +
      '填 0 表示和圖層的打點時間相同。test130 之前的測試用 40，那個值沒有比較過；' +
      '跳躍延遲調小時，停留太短會讓這幾顆明顯偏弱。',
    unit: 'us',
  },
  {
    default: 20,
    group: 'dots',
    key: 'galvo_end_skip_min_run',
    kind: 'number',
    label: '長段的最少點數',
    min: 1,
    step: 1,
    tooltip:
      '點數達到這個值的段才算長段，套用上面兩欄（只走不打）；比它短的段（文字、細線、孤立點）改用下一欄。短段少打幾顆筆畫會變細。',
  },
  {
    default: 5,
    group: 'dots',
    key: 'galvo_short_run_off_factor',
    kind: 'number',
    label: '短段結尾：關光等待倍數',
    max: 20,
    min: 0,
    step: 0.5,
    tooltip:
      '短段的最後一顆打完後，停在原地直到「關光後的等待」達到打點時間的這麼多倍（含雷射關閉延遲）才離開，收掉餘光。' +
      '預設 5 是測試定的值（40 µs→200、60 µs→300、80 µs→400 µs）；超過 5 倍，短的打點時間反而打不出來（60 µs 配 400 µs 破損）。0 則不處理。',
  },
  {
    default: 2000,
    group: 'dots',
    key: 'galvo_list_end_wait',
    kind: 'number',
    label: 'list 結束前等待',
    max: 65535,
    min: 0,
    tooltip:
      '每個 list 最後一顆點打完後，先等這麼久再結束 list。不等的話 list 的最後一段會偏弱（test120）。預設 2000 是測試用的值。0 則不等。',
    unit: 'us',
  },
  {
    default: 0.5,
    group: 'dots',
    key: 'galvo_blank_jump_min',
    kind: 'number',
    label: '段的分界距離',
    min: 0.05,
    step: 0.1,
    tooltip:
      '同一列中，兩顆點相隔超過這個距離就算兩段，各自套用起點補償與結尾處理（剛好等於不分）。' +
      '淺色區的點距常大於它，那裡每顆點自成一段。下一欄的等待也用它判斷原圖的空白。不建議低於 0.3。',
    unit: 'mm',
  },
  {
    default: 0,
    group: 'dots',
    key: 'galvo_blank_jump_wait',
    kind: 'number',
    label: '空白跳躍前等待（舊）',
    max: 65535,
    min: 0,
    tooltip:
      '結尾處理之前的做法：光束要跨過原圖的空白（連續空白達到上一欄的距離）時，先在原地停這麼久再跳。' +
      '結尾處理開著時是多餘的（短段已停滿 5 倍打點時間，長段把餘光留給最後幾顆），所以預設 0；' +
      '只有把結尾處理關掉做對照時才需要，當時用 300。上機確認結尾處理後會移除這一欄。',
    unit: 'us',
  },
  {
    default: '',
    group: 'blend',
    key: 'galvo_strategy',
    kind: 'select',
    label: '拼接策略',
    options: [
      { label: 'K 趟＋漫步（dot-kpass-walk）', value: 'dot-kpass-walk' },
      { label: 'line-baseline', value: 'line-baseline' },
      { label: 'line-report-optimized', value: 'line-report-optimized' },
      { label: 'line-overlap-checkerboard', value: 'line-overlap-checkerboard' },
      { label: 'line-overlap-segments', value: 'line-overlap-segments' },
      { label: 'line-overlap-scanlines', value: 'line-overlap-scanlines' },
      { label: 'line-overlap-pwm', value: 'line-overlap-pwm' },
      { label: 'dot-overlap-blend', value: 'dot-overlap-blend' },
      { label: 'dot-blend-line-core', value: 'dot-blend-line-core' },
    ],
    tooltip:
      '一次決定接縫怎麼處理。「K 趟＋漫步」是在機器上測出來的做法：每個停位把漸層點陣圖分 K 趟打，' +
      '每條縫沿著彎曲的路徑切、每一趟再各自偏移，接縫在正面幾乎看不出來；代價是整體顏色變淺、工時增加。' +
      '它不處理線段圖，線段在這個策略下一律硬切。' +
      '其餘選項是 laser-phy-simulator 的策略 id，用來復現 simulator 上測過的結果。' +
      '下面只顯示目前策略用得到的欄位，填了會蓋過策略本身的設定。' +
      '留空表示不指定：漸層圖逐點淡出、線段走 checkerboard。exp-001～exp-004 尚未實作，選不到。',
  },
  {
    default: 10,
    group: 'blend',
    key: 'galvo_dot_blend_overlap',
    kind: 'number',
    label: '點陣重疊帶寬度',
    min: 0,
    step: 0.5,
    strategies: DOT_BAND,
    tooltip:
      '漸層點陣圖淡出所用的帶狀範圍總寬，接縫兩側各一半。填 0 則點陣直接硬切。' +
      '線段（二值化／深度）走的是另一條帶，兩者互不影響。',
    unit: 'mm',
  },
  {
    default: 'granular',
    group: 'blend',
    key: 'galvo_dot_blend_profile',
    kind: 'select',
    label: '點陣密度曲線',
    options: [
      { label: 'granular（預設）', value: 'granular' },
      { label: 'simple', value: 'simple' },
      { label: 'super-granular', value: 'super-granular' },
      { label: 'linear', value: 'linear' },
    ],
    strategies: [...DOT_BAND, ...KW],
    tooltip:
      '一個區塊的佔比在帶內如何遞減。simple 全程固定一半，最粗糙。' +
      'granular 分四段走 0.75 / 0.5 / 0.5 / 0.25。' +
      'super-granular 分十段從 0.9 降到 0.1，最平滑但收斂最慢。linear 從 1 直線降到 0。' +
      'K 趟＋漫步時，這是「直縫／橫縫隨機混合帶」的分配曲線（兩者都是 0 時沒有作用）；' +
      'MOPA 黑紙的測試檔（test139～141）用的是 linear。',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_vseam_blend',
    kind: 'number',
    label: '直縫隨機混合帶寬度',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip:
      '直縫（左右兩個區塊之間）每一趟的切點兩側共這麼寬的帶子裡，每一顆點依「點陣密度曲線」隨機交給左或右的區塊打，' +
      '不再只看落在切點的哪一邊。對位有誤差時，錯位不會集中成一條縫或重疊線，而是攤成帶內兩組點交錯的質感；' +
      '每顆點仍只打一次，總密度不變。隨機以點的位置決定，同一份文件每次匯出都一樣。' +
      '帶子的一半會先從場鏡在區塊外的餘裕扣掉，直縫的漫步、最小成本路徑與各趟偏移只能用剩下的空間' +
      '（例如區塊 70、場鏡 90 時餘裕 10 mm，帶寬 20 就不能再漫步）。填 0 則照原本的切點硬切。',
    unit: 'mm',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_hseam_blend',
    kind: 'number',
    label: '橫縫隨機混合帶寬度',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip:
      '同上，給橫縫（上下兩個區塊之間），點隨機交給上或下的區塊。和直縫分開設定：' +
      '混合會把每個區塊的點抽稀，MOPA 仍有些微的密度門檻，實測上下方向通常要比左右窄。' +
      '場鏡餘裕只扣這條帶子的一半，不影響直縫。',
    unit: 'mm',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_dot_blend_grain',
    kind: 'number',
    label: '點陣換手格大小',
    min: 0,
    step: 0.5,
    strategies: DOT_BAND,
    tooltip:
      '漸層點陣圖在重疊帶裡以多大的方格為單位換手。填 0 則逐點換手（預設）。' +
      '逐點換手會把每個區塊的點抽稀到它的佔比，但實測點密度低於約一半時幾乎不顯色，' +
      '兩個區塊分開打的點也疊不出原本的深度，接縫因此變淡。' +
      '設成例如 2 mm 時，每一格都由單一區塊用原本的密度整格打完，佔比改成「拿到幾格」。' +
      '格線從機器原點起算。',
    unit: 'mm',
  },
  {
    default:
      '0:0.935,16:0.917,32:0.874,48:0.825,64:0.733,80:0.636,96:0.608,112:0.543,128:0.506,144:0.455,160:0.318,176:0.152,192:0.060,208:0.031,224:0.018,240:0.008,248:0.004,252:0.002,254:0.001,255:0.000',
    group: 'raster',
    key: 'galvo_tone_curve',
    kind: 'text',
    label: '色階曲線',
    tooltip:
      '原圖灰度（0 黑～255 白）要打多少密度（0～1），寫成「灰度:密度」用逗號相連，灰度由小到大，中間線性內插。' +
      '預設是 test127 量的表（密集板、80 µs、K4、起點與結尾處理開啟）：淺色壓在很低的密度，灰度 255 以外都不歸零。' +
      '填 linear 則是原本的線性對應（密度等於黑度）。在二值化門檻之後、密度上下限之前套用。' +
      '換材料、打點時間、K 或起點結尾設定後要重新量。MOPA 圖層固定用線性。',
  },
  {
    default: 0,
    group: 'raster',
    key: 'galvo_tone_min',
    kind: 'number',
    label: '點陣密度下限',
    max: 1,
    min: 0,
    step: 0.05,
    tooltip:
      '漸層點陣圖抖色前的色調重新對應：像素的黑度 t（0 白到 1 黑）變成 下限 + (上限 − 下限) × t，' +
      '純白維持純白。CO2 管只有在前幾毫秒持續出光時每顆點才成立，密度太低的點會變弱甚至不顯色，' +
      '下限讓淺色區維持足夠的點密度。填 0 則不抬。',
  },
  {
    default: 1,
    group: 'raster',
    key: 'galvo_tone_max',
    kind: 'number',
    label: '點陣密度上限',
    max: 1,
    min: 0,
    step: 0.05,
    tooltip:
      '同上的上限。材料在某個密度之後顏色不再變黑、只會更深更焦（木板約 0.8），' +
      '上限把純黑壓在那個密度。填 1 則不壓。',
  },
  {
    default: 'blue-noise',
    group: 'raster',
    key: 'galvo_dither',
    kind: 'select',
    label: 'dither 方式',
    options: [
      { label: '藍噪聲（預設）', value: 'blue-noise' },
      { label: 'Floyd–Steinberg', value: 'fs' },
    ],
    tooltip:
      '漸層圖怎麼變成點。藍噪聲用一張 128 × 128 的遮罩平鋪在機器的像素格上，點的分布均勻、沒有方向性，' +
      '相鄰區塊用的是同一張遮罩；接縫與色階測試都是用它做的。Floyd–Steinberg 是原本的誤差擴散。',
  },
  {
    default: 0,
    group: 'raster',
    key: 'galvo_dot_jitter',
    kind: 'number',
    label: '全幅抖動幅度',
    max: 1,
    min: 0,
    step: 0.005,
    tooltip:
      '整張漸層點陣圖的每一顆點，在 x、y 各自偏移 ± 這個距離內的隨機量，打散格點，讓接縫兩側格點的錯位混進雜訊裡。' +
      '偏移由機器（bsl）在展開點資料時依點的原本位置計算，檔案裡的點仍在格點上、照樣壓縮，大小不變；' +
      '同一份檔案每次打出來都一樣。路徑預覽不會顯示偏移。需要支援 SET_DOT_JITTER 的韌體，舊韌體會拒絕整份工作。' +
      '偏移越大，點越容易疊在一起或空出來，細光斑時整體會變淡、變粗糙（test135f：±0.2 mm 時接縫帶明顯變淡）。填 0 則不抖動。',
    unit: 'mm',
  },
  {
    default: 10,
    group: 'blend',
    key: 'galvo_line_blend_overlap',
    kind: 'number',
    label: '線段重疊帶寬度',
    min: 0,
    step: 0.5,
    strategies: LINE_BAND,
    tooltip:
      '二值化或深度雕刻的線段用來劃分歸屬的帶狀範圍總寬，接縫兩側各一半。填 0 則線段直接硬切。' +
      '和點陣那條帶是分開的，關掉一邊不會影響另一邊。',
    unit: 'mm',
  },
  {
    default: 'super-granular',
    group: 'blend',
    key: 'galvo_line_blend_profile',
    kind: 'select',
    label: '線段密度曲線',
    options: [
      { label: 'super-granular（預設）', value: 'super-granular' },
      { label: 'granular', value: 'granular' },
      { label: 'simple', value: 'simple' },
    ],
    strategies: LINE_BAND,
    tooltip:
      '線段在帶內的佔比如何遞減，選項與點陣那條相同。預設用比點陣更細的 super-granular，' +
      '這也是 simulator 兩邊給不同預設值的原因：點陣怎麼分都是抽稀，線段則是每多一階就多一次跳躍。',
  },
  {
    default: 2,
    group: 'blend',
    key: 'galvo_line_blend_segment',
    kind: 'number',
    label: '齒紋長度',
    min: 0.1,
    step: 0.5,
    strategies: LINE_TEETH,
    tooltip:
      '沿著掃描線，歸屬要維持多長才能換手。齒越短越能遮住沒對準的接縫，但跳躍次數也越多：' +
      '以整面填滿的圖來說，2 mm 約多花 39% 雕刻時間，10 mm 約多花 17%。' +
      '只有 overlap-segments 和 overlap-checkerboard 會用到。',
    unit: 'mm',
  },
  {
    default: 4,
    group: 'blend',
    key: 'galvo_passes',
    kind: 'number',
    label: '趟數 K',
    min: 1,
    strategies: KW,
    tooltip:
      '每個停位把漸層點陣圖分 K 趟打，第 p 趟打行號除以 K 餘 p 的那些行。' +
      '分趟是為了把接縫兩側的深度差異攤平；代價是整體顏色變淺、工時增加。K = 1 等於不分趟。',
  },
  {
    default: 'UDUD',
    group: 'blend',
    key: 'galvo_pass_directions',
    kind: 'text',
    label: '各趟方向',
    strategies: KW,
    tooltip:
      '每一趟的行進方向，一個字母一趟：U 由下往上、D 由上往下；字串比趟數短時循環使用，留空等於 UD 交替。' +
      'K 為奇數時，第一趟和最後一趟同方向，效果沒有測過。刻意做成字串，讓測試時可以自行指定。',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_pass_pause',
    kind: 'number',
    label: '趟與趟之間停頓',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip:
      '同一個停位的兩趟之間停這麼久。主要目的是讓抽風把煙排掉；測試時用 0.5 秒。' +
      '停頓會讓雷射管和板材多冷卻一些，副作用是顏色略有變化，所以比較顏色時兩份工作的停頓要相同。',
    unit: 's',
  },
  {
    default: 6,
    group: 'blend',
    key: 'galvo_vseam_walk',
    kind: 'number',
    label: '直縫漫步幅度',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip:
      '直縫（左右兩個區塊之間）可以偏離格線多遠，正負各這麼多。場鏡在區塊外的餘裕放不下「幅度＋偏移總寬的一半」時，' +
      'swiftray 會自動縮小幅度（再不夠才縮偏移），並在 log 和 seams debug 圖上標出實際值。',
    unit: 'mm',
  },
  {
    default: 7.5,
    group: 'blend',
    key: 'galvo_vseam_spread',
    kind: 'number',
    label: '直縫各趟偏移總寬',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip: '同一條直縫上，第一趟的切點到最後一趟的切點相距多遠；各趟等距排開，第一趟最右。',
    unit: 'mm',
  },
  {
    default: 1,
    group: 'blend',
    key: 'galvo_hseam_walk',
    kind: 'number',
    label: '橫縫漫步幅度',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip: '橫縫（上下兩個區塊之間）可以偏離格線多遠，正負各這麼多。空間不足時同樣自動縮小。',
    unit: 'mm',
  },
  {
    default: 2,
    group: 'blend',
    key: 'galvo_hseam_spread',
    kind: 'number',
    label: '橫縫各趟偏移總寬',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip: '同一條橫縫上，第一趟的切點到最後一趟的切點相距多遠；各趟等距排開，第一趟最下。',
    unit: 'mm',
  },
  {
    default: 10,
    group: 'blend',
    key: 'galvo_seam_walk_length',
    kind: 'number',
    label: '漫步彎曲長度',
    min: 0.5,
    step: 0.5,
    strategies: KW,
    tooltip: '縫大約每隔這個長度轉一次彎，直縫、橫縫共用。調短，縫會變成細碎的鋸齒；調長則接近直線，失去漫步的效果。',
    unit: 'mm',
  },
  {
    default: true,
    group: 'blend',
    key: 'galvo_seam_min_cost',
    kind: 'boolean',
    label: '直縫走最小成本路徑',
    strategies: KW,
    tooltip:
      '直縫在漫步幅度的範圍內改走墨最少的路徑：會繞過跨到隔壁區塊的小突出、盡量切在空白處；' +
      '空白夠寬（1 mm 以上）時各趟的切點收在同一條線上；某個區塊只剩零星幾點時，交給左右鄰居、不為它停靠。' +
      '能繞多遠由「直縫漫步幅度」決定。整片都是墨的地方和純漫步差不多。關閉＝純漫步。橫縫由下一欄決定。',
  },
  {
    default: true,
    group: 'blend',
    key: 'galvo_hseam_min_cost',
    kind: 'boolean',
    label: '橫縫走最小成本路徑',
    strategies: KW,
    tooltip:
      '橫縫也改走墨最少的路徑，做法和直縫相同（把圖轉 90 度來看）：盡量切在空白處，空白夠寬時各趟的切點收在同一條線上。' +
      '能繞多遠由下一欄決定。橫縫彎曲時，接縫附近的每一列會被切成較多短段，補打的次數會增加。' +
      'test131、132 上機後預設開啟（相機上與漫步看不出差別，目視結果見測試報告）；關閉時橫縫只做漫步。',
  },
  {
    default: 6,
    group: 'blend',
    key: 'galvo_hseam_min_cost_range',
    kind: 'number',
    label: '橫縫最小成本的範圍',
    min: 0,
    step: 0.5,
    strategies: KW,
    tooltip:
      '橫縫走最小成本路徑時，最多可以離開原本的接縫線多遠。受場鏡在 tile 外的餘裕限制，空間不足時會自動縮小。' +
      '只在「橫縫走最小成本路徑」開啟時有作用。',
    unit: 'mm',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_pulse_on_time',
    kind: 'number',
    label: '重疊帶打點時間',
    min: 0,
    strategies: DOT_CORE,
    tooltip:
      '帶內每一個點的停留時間，對應 simulator 的 processDot.pulseOnTimeUs。' +
      '填 0 會由掃描間距與雕刻速度推算——也就是線段掃過同一塊地會花的時間——' +
      '讓帶內的深淺和相接的核心區一致。只有拼接策略是 dot-blend-line-core 時才會用到。' +
      'processDot 其餘六項（功率、點距、脈衝週期、跳躍速度、兩個延遲）在下面各有一欄，' +
      '沒有覆寫的項目沿用圖層與前置指令的設定。',
    unit: 'us',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_power',
    kind: 'number',
    label: '重疊帶打點功率',
    max: 100,
    min: 0,
    strategies: DOT_CORE,
    tooltip:
      '帶內打點所用的功率，對應 simulator 的 processDot.powerPct（它預設 100）。' +
      '填 0 表示沿用圖層功率。帶是用來銜接兩塊核心區的，不一定要和雕核心的設定相同——' +
      'simulator 給它一整組獨立參數就是這個原因。',
    unit: '%',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_pitch',
    kind: 'number',
    label: '重疊帶點距',
    min: 0,
    step: 0.05,
    strategies: DOT_CORE,
    tooltip:
      '帶內打點的格距，對應 processDot.dotPitchMm（預設 0.2）。填 0 則沿用點陣圖自己的像素格。' +
      '格子錨定在機器原點，所以相鄰區塊會落在同一批位置、對得上歸屬。',
    unit: 'mm',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_pulse_period',
    kind: 'number',
    label: '重疊帶脈衝週期',
    min: 0,
    strategies: DOT_CORE,
    tooltip: '對應 processDot.pulsePeriodUs（預設 150）。填 0 則沿用圖層頻率換算出來的週期。',
    unit: 'us',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_jump_speed',
    kind: 'number',
    label: '重疊帶跳躍速度',
    min: 0,
    strategies: DOT_CORE,
    tooltip: '對應 processDot.jumpSpeedMmS（預設 7000）。填 0 則沿用 list 前置指令的跳躍速度。',
    unit: 'mm/s',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_laser_on_delay',
    kind: 'number',
    label: '重疊帶雷射開啟延遲',
    strategies: DOT_CORE,
    tooltip: '對應 processDot.laserOnDelayUs（預設 −680，比一般雕刻早得多）。留空則沿用前置指令的值。',
    unit: 'us',
  },
  {
    default: 0,
    group: 'blend',
    key: 'galvo_process_dot_laser_off_delay',
    kind: 'number',
    label: '重疊帶雷射關閉延遲',
    strategies: DOT_CORE,
    tooltip: '對應 processDot.laserOffDelayUs（預設 100）。留空則沿用前置指令的值。',
    unit: 'us',
  },

  // --- list prologue -----------------------------------------------------
  {
    default: 7000,
    group: 'prologue',
    key: 'galvo_jump_speed',
    kind: 'number',
    label: '跳躍速度',
    min: 1,
    tooltip: '雷射關閉時鏡片的移動速度。4000 時光束離開圖案的拖尾較明顯，接縫與牽連測試一律用 7000。',
    unit: 'mm/s',
  },
  {
    default: 200,
    group: 'prologue',
    key: 'galvo_jump_delay_min',
    kind: 'number',
    label: '跳躍延遲（最短）',
    max: 65535,
    min: 0,
    tooltip:
      '每次跳躍後控制卡等待鏡片穩定的時間，距離越長等越久；這是最短跳躍的值。點陣圖的每一顆點都要付這段時間，' +
      '所以會影響工時，也決定點與點之間沒出光多久。CO2：200 → 100 工時有縮短，再小的效果還沒有結論（test102）。' +
      'MOPA：100 與 30 曾量到同樣的工時（12/01，只有一次），還不能當成「沒有影響」：也可能是設定沒有生效，待參數測試 2-0 確認。' +
      '改了之後，起點補償表和短段的關光倍數都要重新量。' +
      '這三欄都沒有覆寫時不會寫進工作，機器用自己的值（200／400／10）；覆寫任何一欄，三欄都會寫入，' +
      '只在工作開始時套用一次。需要韌體支援（promark-updates 74524ad 之後）。',
    unit: 'us',
  },
  {
    default: 400,
    group: 'prologue',
    key: 'galvo_jump_delay_max',
    kind: 'number',
    label: '跳躍延遲（最長）',
    max: 65535,
    min: 0,
    tooltip: '跳躍距離達到下一欄的長度時的等待時間。不可小於最短值。',
    unit: 'us',
  },
  {
    default: 10,
    group: 'prologue',
    key: 'galvo_jump_delay_limit',
    kind: 'number',
    label: '跳躍延遲：長跳躍的距離',
    min: 0.1,
    step: 1,
    tooltip: '跳躍距離從 0 到這個長度，等待時間由最短值線性增加到最長值；更長的跳躍都用最長值。',
    unit: 'mm',
  },
  {
    default: -680,
    group: 'prologue',
    key: 'galvo_laser_on_delay',
    kind: 'number',
    label: '雷射開啟延遲',
    tooltip: '鏡片開始移動後多久才出光。負值表示先出光，用來補償雷射管達到功率所需的時間，' + '所以預設值是負的。',
    unit: 'us',
  },
  {
    default: 200,
    group: 'prologue',
    key: 'galvo_laser_off_delay',
    kind: 'number',
    label: '雷射關閉延遲',
    tooltip:
      '鏡片停下後雷射還要持續出光多久，避免線段末端雕不足。點陣圖的每一顆點打完也都要等這段時間，' +
      '所以直接影響工時：每顆點的實際耗時約是打點時間＋這個值（MOPA 實測 200 → 50 明顯變快，12/01）。' +
      'swiftray 的預估時間已經把它算進每顆點。CO2 的短段關光倍數把這段時間算在內，改了要重新量。',
    unit: 'us',
  },
  {
    default: 100,
    group: 'prologue',
    key: 'galvo_scanner_mark_delay',
    kind: 'number',
    label: '振鏡雕刻延遲',
    min: 0,
    tooltip: '一段雕刻結束後，留給鏡片穩定下來的時間，之後才執行下一個指令。',
    unit: 'us',
  },
  {
    default: 50,
    group: 'prologue',
    key: 'galvo_scanner_polygon_delay',
    kind: 'number',
    label: '振鏡轉角延遲',
    min: 0,
    tooltip: '兩段雕刻之間的轉角處，留給鏡片穩定下來的時間。',
    unit: 'us',
  },
  {
    default: true,
    group: 'prologue',
    key: 'galvo_standby',
    kind: 'boolean',
    label: '待機脈衝',
    tooltip:
      '送出待機（預游離）脈衝串，讓 CO2 雷射管在兩段雕刻之間保持預備狀態。' +
      'Mopa 圖層不論這裡怎麼設都會跳過——預游離是 CO2 才有的概念。',
  },
  {
    default: 100,
    group: 'prologue',
    key: 'galvo_standby_period',
    kind: 'number',
    label: '待機脈衝週期',
    min: 1,
    tooltip: '待機脈衝串的週期。',
    unit: 'us',
  },
  {
    default: 1,
    group: 'prologue',
    key: 'galvo_standby_width',
    kind: 'number',
    label: '待機脈衝寬度',
    min: 1,
    tooltip:
      '單一待機脈衝的寬度。SDK 只接受整數微秒，所以會四捨五入並且下限為 1——' + '小於 0.5 的值送到板子上會變成 0。',
    unit: 'us',
  },
  {
    default: 8000,
    group: 'prologue',
    key: 'galvo_mo_delay',
    kind: 'number',
    label: '開雷射等待（MO delay）',
    min: 0,
    tooltip:
      'ENABLE_LASER 的參數：板卡打開雷射主振盪器（MO）後等多久才繼續。每個區塊只開一次、' +
      '結尾才關，中間的 list 不再重複開關。Mopa 模組頭需要這段暖機：工廠實測 5 ms 略有缺點、' +
      '10 ms 完整，業界建議 8 ms。CO2 模組頭沒有 MO，但指令與這段時間仍照樣送出、計入預估時間；' +
      '板卡在 CO2 上是否真的等待沒有確認過。',
    unit: 'us',
  },
  {
    default: 0,
    group: 'prologue',
    key: 'galvo_mopa_pulse_length',
    kind: 'number',
    label: 'Mopa 脈衝寬度',
    min: 0,
    tooltip:
      '脈衝設定指令（opcode 12）的第二個參數，只有 Mopa 圖層會照這裡的值送，預設 0（執行端一直以來用的值），一般不用改。' +
      '這不是 Mopa 的脈衝寬度：脈衝寬度（ns）來自圖層的「脈衝寬度」設定，走第三個參數。' +
      'CO2 模組頭沒有獨立的功率輸入——佔空比就是功率——所以第二個參數由圖層功率推算，忽略這裡的值。',
    unit: 'us',
  },
];

/**
 * Whether a field is read under `strategy` ('' or absent for none named), and so whether the
 * panel shows it and the export sends it.
 */
export const isGalvoDevFieldActive = (field: GalvoDevSettingField, strategy: string | undefined): boolean =>
  !field.strategies || (field.strategies as ReadonlyArray<string>).includes(strategy ?? '');

/**
 * The overrides to hand swiftray: everything stored, less the fields the strategy in use does
 * not read. Those keep their values in storage, for when the strategy is switched back, but an
 * override nobody can see must not go on changing the export. Keys no field describes any more
 * (settings since taken off the panel) pass through as they are.
 */
export const getActiveGalvoDevOverrides = (stored: GalvoDevOverrides | null | undefined): GalvoDevOverrides => {
  const overrides = { ...stored };
  const strategy = overrides.galvo_strategy;

  for (const field of GALVO_DEV_SETTING_FIELDS) {
    if (!isGalvoDevFieldActive(field, strategy)) delete overrides[field.key];
  }

  return overrides;
};

/** swiftray's own defaults, for display. An untouched key is never sent. */
export const galvoDevDefaults: GalvoDevConfig = GALVO_DEV_SETTING_FIELDS.reduce(
  (acc, field) => ({ ...acc, [field.key]: field.default }),
  {} as GalvoDevConfig,
);

export type GalvoDevOverrides = Partial<GalvoDevConfig>;
