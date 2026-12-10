/** Scene units per mm, as in placeNewContent and the other generators */
export const SCENE_PER_MM = 10;

/** Inclusive input ranges in mm; every size takes 0.1 mm steps */
export const LIMITS = {
  coaster: { size: { max: 150, min: 40 } },
  nameplate: { height: { max: 80, min: 20 }, width: { max: 200, min: 60 } },
} as const;

export const COASTER = {
  /** side of the central square holding the motif and text, as a share of the diameter / side */
  contentShare: 0.6,
  /** corner radius of the rounded square (mm) */
  cornerRadiusMm: 4,
  defaultSizeMm: 90,
  /** with both a motif and text: the motif takes the top 60% of the square, the text the bottom 30% */
  motifShare: 0.6,
  /** tallest lettering (mm) */
  textMaxHeightMm: 12,
  textShare: 0.3,
} as const;

export const NAMEPLATE = {
  cornerRadiusMm: 3,
  defaultHeightMm: 40,
  defaultWidthMm: 120,
  holeDiameterMm: 4,
  /** hole centres from the left and right edges (mm) */
  holeEdgeDistanceMm: 6,
  /** the text box is inset this much on every side (mm) */
  textInsetMm: 4,
  /** left and right inset of the text box when there are holes (mm) */
  textInsetWithHolesMm: 12,
  /** tallest lettering, as a share of the plate height */
  textMaxHeightShare: 0.6,
} as const;

/** One single line of at most this many grapheme clusters */
export const MAX_TEXT_GRAPHEMES = 40;

/** Lettering shorter than this cannot be engraved legibly: the fit error appears (mm) */
export const MIN_TEXT_HEIGHT_MM = 3;

/** Quiet time after the last edit before the preview is rebuilt */
export const BUILD_QUIET_MS = 150;

/** Layer colours of an import; the cut layer is the one the cut-settings notice points at */
export const LAYER_COLORS = {
  cut: '#000000',
  engrave: '#ff7a45',
} as const;

/** Preview colours; the legend and the drawn paths share them */
export const PREVIEW_COLORS = {
  cut: '#f00',
  engrave: '#000',
} as const;
