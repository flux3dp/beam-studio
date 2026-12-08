import { bm2PnPPoints } from '@core/app/constants/fisheyeCameraConstants';

const mockSolvePnPCalculate = jest.fn();

jest.mock('@core/helpers/api/camera-calibration', () => ({
  cameraCalibrationApi: { solvePnPCalculate: (...args: any[]) => mockSolvePnPCalculate(...args) },
}));

const mockAutoLocateMarks = jest.fn();

jest.mock(
  './autoLocateMarks',
  () =>
    (...args: any[]) =>
      mockAutoLocateMarks(...args),
);

import autoSolvePnP from './autoSolvePnP';

const params = { d: [[0]], k: [[1]] } as any;
const exposureRounds = [[75], [50, 125]];
const run = (options = {}) => autoSolvePnP({ exposureRounds, params, points: bm2PnPPoints, ...options });
// 16 distinct points, in the order of the reference points: four per quadrant
const points = Array.from({ length: 16 }, (_, i) => [i, i * 10] as [number, number]);

describe('autoSolvePnP', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAutoLocateMarks.mockResolvedValue({ highResidual: false, points, rms: 0.4, success: true });
    mockSolvePnPCalculate.mockResolvedValue({ data: { rvec: [[1]], tvec: [[2]] }, success: true });
  });

  test('locates the 16 marks with the given exposure rounds and solves the four quadrants', async () => {
    const res = await run();

    const [options] = mockAutoLocateMarks.mock.calls[0];

    expect(options.params).toBe(params);
    expect(options.exposureRounds).toBe(exposureRounds);
    expect(options.cameraIndex).toBeUndefined();
    expect(options.rMax).toBeUndefined();
    expect(options.refPoints).toHaveLength(16);
    expect(options.refPoints.slice(0, 4)).toEqual(bm2PnPPoints.topLeft);
    expect(options.refPoints.slice(12)).toEqual(bm2PnPPoints.bottomRight);

    expect(mockSolvePnPCalculate.mock.calls).toEqual([
      [0, points.slice(0, 4), [...bm2PnPPoints.topLeft]],
      [0, points.slice(4, 8), [...bm2PnPPoints.topRight]],
      [0, points.slice(8, 12), [...bm2PnPPoints.bottomLeft]],
      [0, points.slice(12, 16), [...bm2PnPPoints.bottomRight]],
    ]);
    expect(res).toEqual({
      highResidual: false,
      imgPoints: {
        bottomLeft: points.slice(8, 12),
        bottomRight: points.slice(12, 16),
        topLeft: points.slice(0, 4),
        topRight: points.slice(4, 8),
      },
      rms: 0.4,
      rvecs: { bottomLeft: [[1]], bottomRight: [[1]], topLeft: [[1]], topRight: [[1]] },
      success: true,
      tvecs: { bottomLeft: [[2]], bottomRight: [[2]], topLeft: [[2]], topRight: [[2]] },
    });
  });

  test('shoots with the given camera and solves at the given height', async () => {
    await run({ cameraIndex: 1, dh: 7 });

    expect(mockAutoLocateMarks.mock.calls[0][0].cameraIndex).toBe(1);
    expect(mockSolvePnPCalculate.mock.calls.map(([dh]) => dh)).toEqual([7, 7, 7, 7]);
  });

  test('carries the high-residual flag', async () => {
    mockAutoLocateMarks.mockResolvedValue({ highResidual: true, points, rms: 1.8, success: true });

    expect(await run()).toMatchObject({ highResidual: true, rms: 1.8, success: true });
    expect(mockSolvePnPCalculate).toHaveBeenCalledTimes(4);
  });

  test('passes a failure to locate the marks on without solving', async () => {
    const failure = { matched: 14, reason: 'NOT_ENOUGH_MARKS', rms: 0.3, success: false };

    mockAutoLocateMarks.mockResolvedValue(failure);

    expect(await run()).toEqual(failure);
    expect(mockSolvePnPCalculate).not.toHaveBeenCalled();
  });

  test('splits the starting points of a failure by quadrant, in the order of the reference points', async () => {
    mockAutoLocateMarks.mockResolvedValue({
      initialPoints: points,
      matched: 14,
      reason: 'NOT_ENOUGH_MARKS',
      success: false,
    });

    const res = await run();

    expect(res).toMatchObject({ matched: 14, reason: 'NOT_ENOUGH_MARKS', success: false });
    expect((res as any).imgPoints).toEqual({
      bottomLeft: points.slice(8, 12),
      bottomRight: points.slice(12, 16),
      topLeft: points.slice(0, 4),
      topRight: points.slice(4, 8),
    });
    expect(res).not.toHaveProperty('initialPoints');
  });

  test('solves no further quadrant once cancelled', async () => {
    const res = await run({ isCancelled: () => mockSolvePnPCalculate.mock.calls.length >= 2 });

    expect(res).toEqual({ reason: 'CANCELLED', success: false });
    expect(mockSolvePnPCalculate).toHaveBeenCalledTimes(2);
  });

  test('reports a quadrant that cannot be solved', async () => {
    mockSolvePnPCalculate
      .mockResolvedValueOnce({ data: { rvec: [[1]], tvec: [[2]] }, success: true })
      .mockResolvedValueOnce({ success: false });

    expect(await run()).toEqual({ reason: 'SOLVE_PNP_FAILED', success: false });
    expect(mockSolvePnPCalculate).toHaveBeenCalledTimes(2);
  });
});
