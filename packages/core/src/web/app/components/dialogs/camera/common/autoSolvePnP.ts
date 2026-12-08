import type { AutoPnPFailReason } from '@core/helpers/api/camera-calibration';
import { cameraCalibrationApi } from '@core/helpers/api/camera-calibration';
import type { FisheyeCaliParameters } from '@core/interfaces/FisheyePreview';

import autoLocateMarks from './autoLocateMarks';

const REGIONS = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const;

type Region = (typeof REGIONS)[number];

export type AutoSolvePnPResult =
  | {
      /** after `NOT_ENOUGH_MARKS`: starting points per quadrant for the manual steps (see `autoLocateMarks`) */
      imgPoints?: Record<Region, Array<[number, number]>>;
      matched?: number;
      reason: 'CANCELLED' | 'NO_IMAGE' | 'SOLVE_PNP_FAILED' | AutoPnPFailReason;
      rms?: null | number;
      success: false;
    }
  | {
      /** every mark was found but the residual is over the gate: the caller asks the user before going on */
      highResidual: boolean;
      imgPoints: Record<Region, Array<[number, number]>>;
      rms: number;
      rvecs: Record<Region, number[][]>;
      success: true;
      tvecs: Record<Region, number[][]>;
    };

const splitByRegion = (points: Array<[number, number]>) =>
  Object.fromEntries(REGIONS.map((region, i) => [region, points.slice(i * 4, i * 4 + 4)])) as Record<
    Region,
    Array<[number, number]>
  >;

interface Options {
  cameraIndex?: number;
  /** the height `solvePnPCalculate` gets */
  dh?: number;
  /** see `autoLocateMarks`; omitted, one photo at the camera's exposure */
  exposureRounds?: ReadonlyArray<ReadonlyArray<number>>;
  isCancelled?: () => boolean;
  onProgress?: (taken: number, total: number) => void;
  params: FisheyeCaliParameters;
  /** the four marks of each quadrant, mm */
  points: Record<Region, ReadonlyArray<readonly [number, number]>>;
  rMax?: number;
  tightTol?: number;
}

/**
 * Locate the 16 marks of a four-quadrant layout (fbm2, the fbb2 / fhx2rf wide-angle camera) and solve the
 * quadrant poses without user input. The camera must already be where the poses are wanted.
 */
const autoSolvePnP = async ({
  cameraIndex,
  dh = 0,
  exposureRounds,
  isCancelled,
  onProgress,
  params,
  points,
  rMax,
  tightTol,
}: Options): Promise<AutoSolvePnPResult> => {
  const refPoints = REGIONS.flatMap((region) => points[region].map(([x, y]) => [x, y] as [number, number]));
  const located = await autoLocateMarks({
    cameraIndex,
    exposureRounds,
    isCancelled,
    onProgress,
    params,
    refPoints,
    rMax,
    tightTol,
  });

  if (!located.success) {
    const { initialPoints, ...failure } = located;

    return { ...failure, imgPoints: initialPoints && splitByRegion(initialPoints) };
  }

  const result = {
    highResidual: located.highResidual,
    imgPoints: {},
    rms: located.rms,
    rvecs: {},
    success: true,
    tvecs: {},
  } as Extract<AutoSolvePnPResult, { success: true }>;

  for (let i = 0; i < REGIONS.length; i++) {
    const region = REGIONS[i];
    const imgPoints = located.points.slice(i * 4, i * 4 + 4);

    if (isCancelled?.()) return { reason: 'CANCELLED', success: false };

    const res = await cameraCalibrationApi.solvePnPCalculate(dh, imgPoints, refPoints.slice(i * 4, i * 4 + 4));

    if (!res.success) return { reason: 'SOLVE_PNP_FAILED', success: false };

    result.imgPoints[region] = imgPoints;
    result.rvecs[region] = res.data.rvec;
    result.tvecs[region] = res.data.tvec;
  }

  return result;
};

export default autoSolvePnP;
