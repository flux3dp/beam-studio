import { dpmm } from '@core/app/actions/beambox/constant';

/**
 * The marks of the Promark camera calibration: four ArUco tags (DICT_4X4_50) in the corners of the field,
 * engraved bright on black card. A tag is 6 × 6 cells with its border; each path holds the engraved cells (the
 * tag's black ones) in cell units, one rectangle per run of cells in a row. Spec: docs/prd/auto-solve-pnp-promark.md.
 */
export const TAG_SIZE_MM = 20;

const TAG_CELLS = 6;

/** id → engraved cells; generated with cv2.aruco.generateImageMarker and decoded back from the drawing */
const TAG_PATHS: Record<number, string> = {
  4: 'M0 0h6v1h-6zM0 1h2v1h-2zM3 1h1v1h-1zM5 1h1v1h-1zM0 2h2v1h-2zM3 2h3v1h-3zM0 3h1v1h-1zM2 3h2v1h-2zM5 3h1v1h-1zM0 4h1v1h-1zM4 4h2v1h-2zM0 5h6v1h-6z',
  6: 'M0 0h6v1h-6zM0 1h1v1h-1zM2 1h2v1h-2zM5 1h1v1h-1zM0 2h1v1h-1zM4 2h2v1h-2zM0 3h3v1h-3zM4 3h2v1h-2zM0 4h1v1h-1zM4 4h2v1h-2zM0 5h6v1h-6z',
  8: 'M0 0h6v1h-6zM0 1h1v1h-1zM5 1h1v1h-1zM0 2h1v1h-1zM4 2h2v1h-2zM0 3h1v1h-1zM3 3h1v1h-1zM5 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM4 4h2v1h-2zM0 5h6v1h-6z',
  9: 'M0 0h6v1h-6zM0 1h1v1h-1zM3 1h3v1h-3zM0 2h1v1h-1zM5 2h1v1h-1zM0 3h2v1h-2zM3 3h1v1h-1zM5 3h1v1h-1zM0 4h2v1h-2zM4 4h2v1h-2zM0 5h6v1h-6z',
};

/** top-left, top-right, bottom-left, bottom-right */
const CORNER_IDS = [8, 9, 6, 4] as const;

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

/** the corner of each tag nearest the field corner, in layout order: what the manual steps drag and the check shows */
export const getTagOuterCorners = (width: number): Array<[number, number]> =>
  getTagCorners(width).map(({ corners }, i) => corners[[0, 1, 3, 2][i]]);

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
  | { found: number; reason: 'DUPLICATE_TAG' | 'NOT_ENOUGH_MARKS'; success: false }
  | { imgPoints: Array<[number, number]>; refPoints: Array<[number, number]>; success: true };

/**
 * Pair the tags `autoPnPTags` found with the layout of the field: 16 image points and their bed points, every
 * corner at its nominal position. Other ids are ignored; a missing or a repeated one fails (a repeat is a sheet
 * engraved twice, and picking one would be a guess).
 */
export const pairTags = (
  tags: Array<{ corners: Array<[number, number]>; id: number }>,
  width: number,
): PairTagsResult => {
  const layout = getTagCorners(width);
  const found = layout.map(({ id }) => tags.filter((tag) => tag.id === id));
  const count = found.filter((copies) => copies.length > 0).length;

  if (found.some((copies) => copies.length > 1)) return { found: count, reason: 'DUPLICATE_TAG', success: false };

  if (count < layout.length) return { found: count, reason: 'NOT_ENOUGH_MARKS', success: false };

  return {
    imgPoints: found.flatMap(([tag]) => tag.corners),
    refPoints: layout.flatMap(({ corners }) => corners),
    success: true,
  };
};
