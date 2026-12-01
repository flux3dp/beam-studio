import { dpmm } from '@core/app/actions/beambox/constant';

/**
 * The marks of the Promark camera calibration: four ArUco tags (DICT_4X4_50) in the corners of the field,
 * engraved bright on black card. A tag is 6 × 6 cells with its border; each path holds the engraved cells (the
 * tag's black ones) in cell units, one rectangle per run of cells in a row. Spec: docs/prd/auto-solve-pnp-promark.md.
 */
export const TAG_SIZE_MM = 20;

export const TAG_CELLS = 6;

/** id → engraved cells; generated with cv2.aruco.generateImageMarker and decoded back from the drawing */
export const TAG_PATHS: Record<number, string> = {
  0: 'M0 0h6v1h-6zM0 1h1v1h-1zM2 1h1v1h-1zM5 1h1v1h-1zM0 2h2v1h-2zM3 2h1v1h-1zM5 2h1v1h-1zM0 3h3v1h-3zM5 3h1v1h-1zM0 4h3v1h-3zM4 4h2v1h-2zM0 5h6v1h-6z',
  1: 'M0 0h6v1h-6zM0 1h6v1h-6zM0 2h1v1h-1zM5 2h1v1h-1zM0 3h1v1h-1zM2 3h2v1h-2zM5 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM4 4h2v1h-2zM0 5h6v1h-6z',
  2: 'M0 0h6v1h-6zM0 1h3v1h-3zM5 1h1v1h-1zM0 2h3v1h-3zM5 2h1v1h-1zM0 3h3v1h-3zM4 3h2v1h-2zM0 4h1v1h-1zM3 4h1v1h-1zM5 4h1v1h-1zM0 5h6v1h-6z',
  3: 'M0 0h6v1h-6zM0 1h1v1h-1zM2 1h2v1h-2zM5 1h1v1h-1zM0 2h1v1h-1zM2 2h2v1h-2zM5 2h1v1h-1zM0 3h2v1h-2zM3 3h3v1h-3zM0 4h2v1h-2zM4 4h2v1h-2zM0 5h6v1h-6z',
};

/** top-left, top-right, bottom-left, bottom-right */
const CORNER_IDS = [0, 1, 2, 3] as const;

/**
 * Field width (mm) → where the tags start on both axes: the near ones at `[0]`, the far ones at `[1]`. Each pair
 * is symmetric about the field centre (`[0] + [1] + TAG_SIZE_MM === width`): the burn spread grows every tag
 * by about 0.3 mm per side, and only a symmetric layout cancels it out of the pose.
 */
export const TAG_LAYOUT: Record<number, [number, number]> = {
  70: [10, 40],
  110: [10, 80],
  150: [20, 110],
  200: [20, 160],
  220: [20, 180],
};

const getTagOrigins = (width: number): Array<{ id: number; x: number; y: number }> => {
  const [near, far] = TAG_LAYOUT[width];

  return CORNER_IDS.map((id, i) => ({ id, x: i % 2 ? far : near, y: i < 2 ? near : far }));
};

/** bed position (mm) of each tag corner, in the order ArUco reports them: clockwise from the tag's top-left */
export const getTagCorners = (width: number): Array<{ corners: Array<[number, number]>; id: number }> =>
  getTagOrigins(width).map(({ id, x, y }) => ({
    corners: [
      [x, y],
      [x + TAG_SIZE_MM, y],
      [x + TAG_SIZE_MM, y + TAG_SIZE_MM],
      [x, y + TAG_SIZE_MM],
    ],
    id,
  }));

/** per tag in layout order: which of its clockwise corners is nearest the field corner */
const OUTER_CORNER = [0, 1, 3, 2];

/** the corner of each tag nearest the field corner, in layout order: what the manual steps drag and the check shows */
export const getTagOuterCorners = (width: number): Array<[number, number]> =>
  getTagCorners(width).map(({ corners }, i) => corners[OUTER_CORNER[i]]);

const det3 = (m: number[][]): number =>
  m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
  m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
  m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);

/**
 * Least-squares affine map from bed points to image points, or null when they are collinear. The camera looks
 * almost straight down, so an affine map from the found tags places a missing corner well enough to start a drag.
 */
const fitAffine = (
  bed: Array<[number, number]>,
  img: Array<[number, number]>,
): ((point: [number, number]) => [number, number]) | null => {
  // normal equations (AᵀA) p = Aᵀb with the rows [x, y, 1] of A, solved by Cramer's rule for u and v
  const ata = [0, 1, 2].map((r) => [0, 1, 2].map((c) => bed.reduce((sum, p) => sum + [...p, 1][r] * [...p, 1][c], 0)));
  const det = det3(ata);

  if (Math.abs(det) < 1e-9) return null;

  const solve = (axis: 0 | 1) => {
    const atb = [0, 1, 2].map((r) => bed.reduce((sum, p, i) => sum + [...p, 1][r] * img[i][axis], 0));

    return [0, 1, 2].map((c) => det3(ata.map((row, r) => row.map((v, j) => (j === c ? atb[r] : v)))) / det);
  };
  const [u, v] = [solve(0), solve(1)];

  return ([x, y]) => [u[0] * x + u[1] * y + u[2], v[0] * x + v[1] * y + v[2]];
};

/**
 * The calibration scene for one field width, in the shape of the `promark-calibration-<width>.bvg` files it
 * replaces. The dark fill matters: Swiftray skips a filled path whose fill is near white.
 */
export const buildTagScene = (
  width: number,
  layer: { fillInterval: number; frequency: number; power: number; pulseWidth: number; speed: number },
): string => {
  const size = width * dpmm;
  const scale = (TAG_SIZE_MM * dpmm) / TAG_CELLS;
  const tags = getTagOrigins(width)
    .map(
      ({ id, x, y }) =>
        `<path id="tag_${id}" fill="#3F51B5" stroke="none" transform="translate(${x * dpmm} ${y * dpmm}) scale(${scale})" d="${TAG_PATHS[id]}" />`,
    )
    .join('');

  return (
    `<svg id="svgcontent" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">` +
    `<g data-configName="0" display="inline" class="layer" data-color="#3F51B5" clip-path="url(#scene_mask)" ` +
    `data-speed="${layer.speed}" ` +
    `data-strength="${layer.power}" data-frequency="${layer.frequency}" data-pulseWidth="${layer.pulseWidth}" ` +
    `data-fillInterval="${layer.fillInterval}" data-ink="3" data-repeat="1" data-height="-3" data-zstep="0" ` +
    `data-diode="0" data-module="15" data-backlash="0"><title>1</title>${tags}</g></svg>`
  );
};

export type PairTagsResult =
  | { found: number; initialPoints?: Array<[number, number]>; reason: 'NOT_ENOUGH_MARKS'; success: false }
  /** initialPoints: where the manual steps start, the outer corners of the layout; absent when no tag was found */
  | { found: number; reason: 'DUPLICATE_TAG'; success: false }
  | { imgPoints: Array<[number, number]>; refPoints: Array<[number, number]>; success: true };

/**
 * Pair the tags `autoPnPTags` found with the layout of the field: 16 image points and their bed points, every
 * corner at its nominal position. Other ids are ignored; a missing or a repeated one fails (a repeat is a sheet
 * engraved twice, and picking one would be a guess). A missing one also returns where the manual steps start: the
 * outer corners of the found tags as found, the missing ones from an affine fit to the found corners.
 */
export const pairTags = (
  tags: Array<{ corners: Array<[number, number]>; id: number }>,
  width: number,
): PairTagsResult => {
  const layout = getTagCorners(width);
  const found = layout.map(({ id }) => tags.filter((tag) => tag.id === id));
  const count = found.filter((copies) => copies.length > 0).length;

  if (found.some((copies) => copies.length > 1)) return { found: count, reason: 'DUPLICATE_TAG', success: false };

  if (count < layout.length) {
    const pairs = layout.flatMap(({ corners }, i) =>
      found[i].length ? corners.map((corner, j) => [corner, found[i][0].corners[j]]) : [],
    ) as Array<[[number, number], [number, number]]>;
    const toImage = count
      ? fitAffine(
          pairs.map(([bed]) => bed),
          pairs.map(([, img]) => img),
        )
      : null;
    // a found tag gives its own outer corner; only the missing ones come from the fit
    const initialPoints = toImage
      ? layout.map(({ corners }, i) =>
          found[i].length ? found[i][0].corners[OUTER_CORNER[i]] : toImage(corners[OUTER_CORNER[i]]),
        )
      : undefined;

    return { found: count, initialPoints, reason: 'NOT_ENOUGH_MARKS', success: false };
  }

  return {
    imgPoints: found.flatMap(([tag]) => tag.corners),
    refPoints: layout.flatMap(({ corners }) => corners),
    success: true,
  };
};
