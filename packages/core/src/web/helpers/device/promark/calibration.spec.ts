const mockLoadSVG = jest.fn();
const mockConvert = jest.fn();

jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: {
    convert: (...args) => mockConvert(...args),
    loadSVG: (...args) => mockLoadSVG(...args),
  },
}));

jest.mock('@core/helpers/layer/layer-config-helper', () => ({ getDefaultConfig: () => ({}) }));

const mockGetPromarkInfo = jest.fn();

jest.mock('./promark-info', () => ({ getPromarkInfo: () => mockGetPromarkInfo() }));

import { LaserType } from '@core/app/constants/promark-constants';
import { UV_FREQUENCY_LIMIT, UV_POWER_LIMIT } from '@core/helpers/layer/uvPowerFrequency';

import { getTagLayerParams, loadCameraCalibrationTagTask, loadTaskToSwiftray } from './calibration';

describe('test loadTaskToSwiftray', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.Desktop, watt: 20 });
    mockLoadSVG.mockResolvedValue({ success: true });
    mockConvert.mockResolvedValue({ success: true });
  });

  test('converts for the given field size rather than the document size', async () => {
    await loadTaskToSwiftray('<svg />', 'fpm1', 200);

    expect(mockLoadSVG).toHaveBeenCalledWith(expect.objectContaining({ data: '<svg />' }), expect.anything(), {
      model: 'fpm1',
      rotaryMode: false,
    });
    expect(mockConvert).toHaveBeenCalledWith('gcode', expect.anything(), {
      isPromark: true,
      model: 'fpm1',
      travelSpeed: 4000,
      workarea: { height: 200, width: 200 },
    });
  });

  test('returns the estimated time of the converted task', async () => {
    mockConvert.mockImplementationOnce(async (_type, { onFinished }) => {
      onFinished(new Blob(), 42.5, {});

      return { success: true };
    });

    expect(await loadTaskToSwiftray('<svg />', 'fpm1', 200)).toBe(42.5);
  });

  test('without a size, leaves the work area to the document', async () => {
    await loadTaskToSwiftray('<svg />', 'fpm1');

    expect(mockConvert).toHaveBeenCalledWith('gcode', expect.anything(), {
      isPromark: true,
      model: 'fpm1',
      travelSpeed: 4000,
    });
  });

  test('throws when loading or converting fails', async () => {
    mockConvert.mockResolvedValueOnce({ error: { message: 'bad' }, success: false });
    await expect(loadTaskToSwiftray('<svg />', 'fpm1', 70)).rejects.toThrow('Failed to convert calibration task: bad');
    mockLoadSVG.mockResolvedValueOnce({ success: false });
    await expect(loadTaskToSwiftray('<svg />', 'fpm1', 70)).rejects.toThrow('Failed to load calibration task');
  });
});

describe('tag calibration task', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoadSVG.mockResolvedValue({ success: true });
    mockConvert.mockResolvedValue({ success: true });
  });

  test.each([
    [LaserType.MOPA, 100, { power: 60, speed: 3000 }],
    [LaserType.MOPA, 60, { power: 100, speed: 1000 }],
    [LaserType.Desktop, 50, { power: 80, speed: 2000 }],
    [LaserType.Desktop, 20, { power: 100, speed: 1000 }],
    [LaserType.UV, 5, { frequency: UV_FREQUENCY_LIMIT.max, power: UV_POWER_LIMIT.min, speed: 1000 }],
  ])('source %i, %i W engraves at %o, fill interval 0.06 mm', (laserType, watt, expected) => {
    mockGetPromarkInfo.mockReturnValue({ laserType, watt });

    expect(getTagLayerParams()).toEqual(expect.objectContaining({ ...expected, fillInterval: 0.06 }));
  });

  test('loads the tag scene of the field width and converts for that field', async () => {
    mockGetPromarkInfo.mockReturnValue({ laserType: LaserType.MOPA, watt: 100 });

    await loadCameraCalibrationTagTask('fpm1', 110);

    const { data } = mockLoadSVG.mock.calls[0][0];

    expect(data).toContain('width="1100"');
    expect(data).toContain('data-speed="3000"');
    expect(data.match(/<path /g)).toHaveLength(4);
    expect(mockConvert).toHaveBeenCalledWith(
      'gcode',
      expect.anything(),
      expect.objectContaining({ workarea: { height: 110, width: 110 } }),
    );
  });
});
