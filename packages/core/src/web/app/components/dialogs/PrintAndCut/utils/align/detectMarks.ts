import { dpmm } from '@core/app/actions/beambox/constant';
import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import workareaManager from '@core/app/svgedit/workarea';
import getOpenCV from '@core/helpers/api/open-cv';

import type { MarkType } from '../../constants';
import { markRadiusPx, TAG_SIZE_MM } from '../../constants';
import type { Point, RigidTransform } from '../rigidTransform';
import { applyRigidTransform, exceedsTolerance, fitRigidTransform, getMatchTolerance } from '../rigidTransform';

import { fitSummary, logAlign, pointMm } from './alignLog';

/** More detected blobs than this means the detection is too noisy to search */
const MAX_DETECTED_MARKS = 20;

/** A mark candidate; `id` is the mark index an ArUco tag names, absent on a dot */
export interface DetectedMark extends Point {
  id?: number;
}

/**
 * Detect the printed alignment marks in an image with fluxghost: dots by the
 * blob detector, using the shared size/circularity window around the printed
 * mark size; ArUco tags by their pattern, keeping the ids the marks use. Kept
 * in one place so the smart sweep and the background detection can never
 * drift apart.
 * @param blob the image
 * @param ratio image px per workarea canvas px
 * @returns mark centers in the image's own px; callers map them back to
 * canvas coordinates with their crop origin and `ratio`
 */
export const detectMarkPoints = async (blob: Blob, ratio: number, markType: MarkType): Promise<DetectedMark[]> => {
  if (markType === 'aruco') {
    const { tags } = await getOpenCV().detectTags(blob, { tag_size: TAG_SIZE_MM * dpmm * ratio });

    return (
      tags
        // the marks are tags 0-3, see buildMarksSvg
        .filter(({ id }) => id < 4)
        // the preview image is rectified, so the mean of the corners is the center
        .map(({ corners, id }) => ({
          id,
          x: corners.reduce((sum, [x]) => sum + x, 0) / corners.length,
          y: corners.reduce((sum, [, y]) => sum + y, 0) / corners.length,
        }))
    );
  }

  const markRadiusOnImage = markRadiusPx * ratio;
  const markArea = Math.PI * markRadiusOnImage ** 2;
  const { points } = await getOpenCV().detectBlobs(blob, {
    max_area: markArea * 1.3,
    min_area: markArea * 0.7,
    min_circularity: 0.7,
  });

  return points.map(([x, y]) => ({ x, y }));
};

const permutations = (items: number[]): number[][] => {
  if (items.length <= 1) return [items];

  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]),
  );
};

const combinations = (n: number, k: number): number[][] => {
  const result: number[][] = [];
  const current: number[] = [];
  const walk = (start: number) => {
    if (current.length === k) {
      result.push([...current]);

      return;
    }

    for (let i = start; i <= n - (k - current.length); i += 1) {
      current.push(i);
      walk(i + 1);
      current.pop();
    }
  };

  walk(0);

  return result;
};

export interface MarkSearch {
  /** Lowest-residual fit over all assignments, even when none is within tolerance: shown as a diagnostic */
  closest: null | RigidTransform;
  /** Number of mark-like blobs found, whatever the fit did with them */
  detectedCount: number;
  /** Tags only: more than one choice of copies fits, so there is no telling which is the sheet */
  isAmbiguous?: boolean;
  /** Where the fit puts the expected marks, in canvas px (`expected` order); null without a fit */
  marks: null | Point[];
  /** Best fit within tolerance, null when the marks could not be matched */
  transform: null | RigidTransform;
}

/**
 * Registration of ArUco marks: tag `id` is expected mark `id`, so there is one
 * assignment to fit and no orientation to guess. A missing id fails; so does
 * a repeated one unless the printed rectangle leaves a single choice.
 */
/** Most ways to pick one copy of each tag id that are worth fitting: up to two sheets' worth and a few strays */
const MAX_TAG_CHOICES = 64;

/**
 * Whether two of the points carry the same tag id. The caller has already merged repeated sightings of one
 * printed tag, so this means a second tag with that id lies on the bed, and nothing says which one is the sheet's
 */
export const hasRepeatedId = (points: DetectedMark[]): boolean => {
  const ids = points.flatMap(({ id }) => (id === undefined ? [] : [id]));

  return new Set(ids).size < ids.length;
};

const findAlignmentById = (expected: Point[], detected: DetectedMark[]): MarkSearch => {
  const copies = expected.map((_, index) => detected.filter(({ id }) => id === index));
  const detectedCount = copies.filter((points) => points.length > 0).length;
  const choices = copies.reduce((count, points) => count * points.length, 1);

  // ponytail: every choice of one copy per id is fitted, fine for a stray tag or a second sheet (16 fits);
  // a bed littered with copies is turned down instead of searched
  if (choices === 0 || choices > MAX_TAG_CHOICES) {
    return { closest: null, detectedCount, marks: null, transform: null };
  }

  // all sheets print the same four ids, so a second tag with one of them (an offcut, the previous sheet) is
  // an ordinary sight. The printed rectangle tells the copies apart: one choice fitting is the sheet, none or
  // several is no answer
  const tolerance = getMatchTolerance(expected);
  const fits = copies
    .reduce<DetectedMark[][]>((picks, points) => picks.flatMap((pick) => points.map((point) => [...pick, point])), [[]])
    .map((pick) => fitRigidTransform(expected, pick))
    .sort((a, b) => a.residual - b.residual);
  // the tolerance is per axis while the order is by overall residual, so a fitting choice can sit behind one
  // that does not: all of them are counted
  const fitting = fits.filter((fit) => !exceedsTolerance(fit, tolerance));
  const isAmbiguous = fitting.length > 1;
  const transform = fitting.length === 1 ? fitting[0] : null;

  return {
    closest: fits[0],
    detectedCount,
    isAmbiguous,
    marks: transform && expected.map((point) => applyRigidTransform(point, transform)),
    transform,
  };
};

/**
 * Correspondence-free registration: the sheet can be placed anywhere at any
 * small rotation, so every assignment of detected blobs to the expected marks
 * is tried and scored by its best-fit rigid transform. The mark rectangle is
 * 180°-symmetric, so among well-fitting assignments the smallest rotation wins
 * — the sheet is assumed to be placed roughly in its printed orientation.
 */
export const findAlignment = (expected: Point[], detected: DetectedMark[]): MarkSearch => {
  if (detected.some(({ id }) => id !== undefined)) return findAlignmentById(expected, detected);

  const detectedCount = detected.length;

  if (detectedCount < expected.length || detectedCount > MAX_DETECTED_MARKS) {
    return { closest: null, detectedCount, marks: null, transform: null };
  }

  const tolerance = getMatchTolerance(expected);
  const expectedOrders = permutations([...expected.keys()]);
  let best: null | RigidTransform = null;
  let closest: null | RigidTransform = null;

  for (const combo of combinations(detectedCount, expected.length)) {
    const detectedPoints = combo.map((index) => detected[index]);

    for (const order of expectedOrders) {
      const fit = fitRigidTransform(
        order.map((index) => expected[index]),
        detectedPoints,
      );

      if (!closest || fit.residual < closest.residual) closest = fit;

      if (exceedsTolerance(fit, tolerance)) continue;

      if (
        !best ||
        Math.abs(fit.angle) < Math.abs(best.angle) ||
        (Math.abs(fit.angle) === Math.abs(best.angle) && fit.residual < best.residual)
      ) {
        best = fit;
      }
    }
  }

  return {
    closest,
    detectedCount,
    marks: best ? expected.map((point) => applyRigidTransform(point, best)) : null,
    transform: best,
  };
};

/**
 * Detect the marks in the current preview background (whole workarea) and fit them
 * @param stage which image is being searched, for the log
 */
export const detectFromBackground = async (
  expected: Point[],
  stage: string,
  markType: MarkType,
): Promise<MarkSearch & { url: string }> => {
  const url = await previewModeBackgroundDrawer.getCameraCanvasUrl({ useCache: false });
  const response = await fetch(url);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const ratio = bitmap.width / workareaManager.width;

  const points = await detectMarkPoints(blob, ratio, markType);
  const detected = points.map((point) => ({ ...point, x: point.x / ratio, y: point.y / ratio }));
  const search = findAlignment(expected, detected);

  logAlign('detect', {
    closestFit: search.closest && fitSummary(search.closest),
    detectedMm: detected.map(pointMm),
    imageWidth: bitmap.width,
    matched: Boolean(search.transform),
    stage,
    ...(markType === 'aruco' && { tagIds: detected.map(({ id }) => id) }),
  });

  return { ...search, url };
};
