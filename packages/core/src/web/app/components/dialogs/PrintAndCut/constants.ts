import { dpmm } from '@core/app/actions/beambox/constant';
import { CanvasElements } from '@core/app/constants/canvasElements';

export const PRINT_AND_CUT_DIALOG_ID = 'print-and-cut';
export const PRINT_AND_CUT_CALIBRATION_DIALOG_ID = 'print-and-cut-calibration';

export const printAndCutSteps = ['setup', 'paper', 'export', 'align'] as const;

export type PrintAndCutStep = (typeof printAndCutSteps)[number];

export interface PaperSize {
  heightMm: number;
  label: string;
  widthMm: number;
}

/**
 * Minimum gap between the content (design + marks) and the paper edge, in mm.
 * Printers have an unprintable border (~3-5mm, up to 6.35mm on some lasers)
 * that clips marks, shifting their detected centroid and misplacing the cut.
 */
export const PRINT_MARGIN_MM = 10;

export const paperSizes = {
  a3: { heightMm: 420, label: 'A3', widthMm: 297 },
  a4: { heightMm: 297, label: 'A4', widthMm: 210 },
  a5: { heightMm: 210, label: 'A5', widthMm: 148 },
  legal: { heightMm: 356, label: 'Legal', widthMm: 216 },
  letter: { heightMm: 279, label: 'Letter', widthMm: 216 },
} as const satisfies Record<string, PaperSize>;

export type PaperSizeKey = keyof typeof paperSizes;

/** Selected output size: a standard paper size, or 'fit' to wrap the content plus print margins */
export type PaperSelection = 'fit' | PaperSizeKey;

/** Diameter of the printed alignment mark circles, in mm */
export const MARK_DIAMETER_MM = 6;
/**
 * Diameter of the base disc printed under each mark, in mm (its color: see
 * utils/markBase). Printers without white ink print nothing for a white base,
 * so it is harmless on ordinary paper; any other color prints a visible disc.
 */
export const MARK_BASE_DIAMETER_MM = 12;

export const markRadiusPx = (MARK_DIAMETER_MM / 2) * dpmm;
export const markBaseRadiusPx = (MARK_BASE_DIAMETER_MM / 2) * dpmm;

/** What is printed at each mark position: a black dot, or an ArUco tag whose id tells which corner it is */
export type MarkType = 'aruco' | 'dot';

/** Width of an ArUco mark, in mm: TAG_CELLS cells of helpers/device/promark/calibration-tags */
export const TAG_SIZE_MM = 12;
/**
 * Clear band around an ArUco mark, in mm (one cell). The detector finds a tag by
 * the contrast around its black border, so the band is reserved whether or not
 * the base is printed.
 */
export const TAG_QUIET_ZONE_MM = 2;

/**
 * Half of the footprint a mark reserves on the sheet (the dot's base disc, the
 * tag plus its quiet zone), in canvas px: how far the marks sit from the layout
 * and how far the content reaches beyond their centers
 */
export const getMarkHalfSizePx = (markType: MarkType): number =>
  markType === 'aruco' ? (TAG_SIZE_MM / 2 + TAG_QUIET_ZONE_MM) * dpmm : markBaseRadiusPx;

/**
 * How far the printed mark itself reaches from its center, in canvas px: a
 * camera tile has to contain that much around a mark to detect it. A tag needs
 * its quiet zone too.
 */
export const getMarkReachPx = (markType: MarkType): number =>
  markType === 'aruco' ? getMarkHalfSizePx(markType) : markRadiusPx;

/**
 * Side length of the background patch kept from a mark-centered retake, 2× the
 * mark size: the rest of the retaken tile is rolled back so its imprecise
 * edges never overwrite neighboring marks or the surrounding image
 */
export const getRefinePatchSizePx = (markType: MarkType): number =>
  2 * (markType === 'aruco' ? TAG_SIZE_MM : MARK_DIAMETER_MM) * dpmm;

/** Floor of the mark fit tolerance, in mm */
export const MATCH_TOLERANCE_MM = 2;
/** Mark fit tolerance as a fraction of the mark rectangle's side length (camera distortion grows with the design) */
export const MATCH_TOLERANCE_RATIO = 0.02;

/**
 * The smart mark sweep assumes the sheet is placed with little rotation;
 * hypotheses and fits implying more than this are rejected there (the full
 * sweep + correspondence-free search still handles larger rotations)
 */
export const MAX_SMART_ANGLE_RAD = (60 * Math.PI) / 180;

export const PDF_DPI = 300;

/** Color of the cut lines: the generated cutting layer and its previews */
export const CUT_COLOR = '#f5222d';

/**
 * Marker attribute on the generated cutting layer group. Lets a repeat run
 * replace the previous cut layer instead of stacking a new one, and lets the
 * resume preview exclude it so the clean printed design is shown.
 */
export const PRINT_AND_CUT_LAYER_ATTR = 'data-pnc-cut';

/**
 * Marker on UV Print layers hidden by Finish but still design content: the
 * flow reads them in place, a user-hidden layer has no marker, and a manual
 * visibility toggle strips it (setLayerVisibility).
 */
export const PRINT_AND_CUT_HIDDEN_ATTR = 'data-pnc-hidden';

/**
 * Elements a cutting layer can cut along: anything with vector geometry
 * (text is converted to path at export time; use references vector symbols)
 */
export const CONTOUR_ELEMENT_SELECTOR = [...CanvasElements.basicPaths, 'use'].join(', ');
