/**
 * Unit tests for the frame-preview (外框預覽) coordinate logic in framing.ts.
 *
 * Focus: the pure-ish `getCoords` extent computation, exercised through the public
 * `FramingTaskManager.startFraming(FramingType.Framing)` path. The single most important
 * behaviour under test is the hidden-layer exclusion at framing.ts:123
 * (`if (layer.getAttribute('display') === 'none') return;`) which backs the release-test
 * sheet row 外框預覽「隱藏的圖層不會進行外框預覽」.
 *
 * The device-motion half of that sheet row (websocket task lifecycle, raw moves) is a
 * human/machine-tier check and is intentionally mocked thin here — we only assert the
 * computed frame corners handed to `deviceMaster.startFraming`.
 */
import { FramingType } from './framing';

// --- mock fns (declared before jest.mock, hoisted) ---
const mockConvertVariableText = jest.fn();
const mockHasVariableText = jest.fn();
const mockGetAllLayers = jest.fn();
const mockGetData = jest.fn();
const mockGetVisibleElementsAndBBoxes = jest.fn();
const mockCheckDeviceStatus = jest.fn();
const mockStartFraming = jest.fn();
const mockStopFraming = jest.fn();
const mockSetFramingLoop = jest.fn();
const mockGetRotaryInfo = jest.fn();
const mockGetSpinningAxis = jest.fn();
const mockGetAddOnInfo = jest.fn();
const mockSwiftrayOn = jest.fn();
const mockSwiftrayOff = jest.fn();
const mockPromarkGet = jest.fn();
const mockClearSelection = jest.fn();
const mockOpenMessage = jest.fn();
const mockCloseMessage = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: jest.fn(),
  popUpError: (...args: unknown[]) => mockPopUpError(...args),
}));

jest.mock('@core/helpers/variableText', () => ({
  convertVariableText: (...args: any[]) => mockConvertVariableText(...args),
  hasVariableText: (...args: any[]) => mockHasVariableText(...args),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({
  getAllLayers: (...args: any[]) => mockGetAllLayers(...args),
}));

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (...args: any[]) => mockGetData(...args),
}));

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) =>
    cb({
      Canvas: {
        getVisibleElementsAndBBoxes: (...args: any[]) => mockGetVisibleElementsAndBBoxes(...args),
      },
    }),
}));

// workareaManager: width 3000px, minY 0, maxY 2100 (px). dpmm = 10.
jest.mock('@core/app/svgedit/workarea', () => ({ maxY: 2100, minY: 0, width: 3000 }));

jest.mock(
  '@core/helpers/check-device-status',
  () =>
    (...args: any[]) =>
      mockCheckDeviceStatus(...args),
);

jest.mock('@core/helpers/device-master', () => ({
  getReport: jest.fn().mockResolvedValue({ st_id: 0 }),
  quit: jest.fn(),
  setField: jest.fn(),
  setFramingLoop: (...args: any[]) => mockSetFramingLoop(...args),
  setGalvoParameters: jest.fn(),
  startFraming: (...args: any[]) => mockStartFraming(...args),
  stopFraming: (...args: any[]) => mockStopFraming(...args),
}));

jest.mock('@core/helpers/addOn/rotary', () => ({
  getRotaryInfo: (...args: any[]) => mockGetRotaryInfo(...args),
  getSpinningAxis: (...args: any[]) => mockGetSpinningAxis(...args),
}));

jest.mock('@core/app/constants/addOn', () => ({
  ...jest.requireActual('@core/app/constants/addOn'),
  getAddOnInfo: (...args: any[]) => mockGetAddOnInfo(...args),
}));

jest.mock('@core/helpers/api/swiftray-client', () => ({
  swiftrayClient: {
    checkVersion: () => true,
    off: (...args: any[]) => mockSwiftrayOff(...args),
    on: (...args: any[]) => mockSwiftrayOn(...args),
  },
}));

jest.mock('./promark/promark-data-store', () => ({ get: (...args: any[]) => mockPromarkGet(...args) }));

jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: (...args: any[]) => mockClearSelection(...args) }));

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: {
    closeMessage: (...args: any[]) => mockCloseMessage(...args),
    openMessage: (...args: any[]) => mockOpenMessage(...args),
  },
  MessageLevel: { INFO: 'info', LOADING: 'loading', WARNING: 'warning' },
}));

// version checker: meetRequirement always false → skip job-origin machinery
jest.mock('@core/helpers/version-checker', () => () => ({ meetRequirement: () => false }));

// --- heavy transitive imports of framing.ts, stubbed so the worker/canvas chains don't load ---
jest.mock('@core/app/actions/beambox/export-funcs', () => ({ getMetadata: jest.fn() }));
jest.mock('@core/app/actions/beambox/export-funcs-swiftray', () => ({
  fetchFramingTaskCode: jest.fn(),
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));
jest.mock('@core/helpers/image/svgStringToCanvas', () => jest.fn());
jest.mock('@core/helpers/api/utils-ws', () => jest.fn());

// Import AFTER mocks.
import FramingTaskManager from './framing';

const PROMARK_DEVICE = {
  model: 'fpm1',
  name: 'Promark Test',
  serial: 'PM-0001',
  version: '4.0.0',
} as any;

/**
 * Build a layer <g> with a given display attribute. The real SVG structure is a
 * `g.layer` group; getCoords only reads `getAttribute('display')` off it.
 */
const makeLayer = (id: string, display?: string): SVGGElement => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g') as SVGGElement;

  g.setAttribute('class', 'layer');
  g.setAttribute('data-testid', id);

  if (display) g.setAttribute('display', display);

  return g;
};

/** IRect-shaped bbox helper. elem tag defaults to 'rect' so the (g && 0x0) guard is not hit. */
const bbox = (x: number, y: number, width: number, height: number, tag = 'rect') => ({
  bbox: { height, width, x, y },
  elem: { tagName: tag },
});

describe('framing.ts — getCoords frame-preview coordinate logic (via Promark Framing)', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // convertVariableText returns a revert callback (may be undefined-safe)
    mockConvertVariableText.mockResolvedValue(jest.fn());
    mockHasVariableText.mockReturnValue(false);
    // repeat > 0 for every layer so none are skipped by the repeat===0 guard
    mockGetData.mockReturnValue(1);
    // Promark, no rotary → getRotaryInfo returns null (skips rotary timer branch)
    mockGetRotaryInfo.mockReturnValue(null);
    mockGetAddOnInfo.mockReturnValue({ redLight: false });
    mockCheckDeviceStatus.mockResolvedValue(true);
    mockStartFraming.mockResolvedValue(undefined);
    // no red-dot calibration → skip applyRedDot path
    mockPromarkGet.mockReturnValue({ redDot: null });
  });

  /** Extract the [minX,minY]/[maxX,maxY] corner pair passed to deviceMaster.startFraming. */
  const runFramingAndGetPoints = async (): Promise<Array<[number, number]>> => {
    const manager = new FramingTaskManager(PROMARK_DEVICE);

    await manager.startFraming(FramingType.Framing, {});
    expect(mockStartFraming).toHaveBeenCalledTimes(1);

    return mockStartFraming.mock.calls[0][0].points;
  };

  test('BeamGo sends a closed rectangle and explicit power without Promark calibration', async () => {
    mockGetAllLayers.mockReturnValue([makeLayer('beamgo')]);
    mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 200, 200)]);

    const deviceMaster = jest.requireMock('@core/helpers/device-master');
    const manager = new FramingTaskManager({ ...PROMARK_DEVICE, model: 'fbg1' });

    await manager.startFraming(FramingType.Framing, { lowPower: 30 });

    const request = mockStartFraming.mock.calls[0][0];

    expect(request.framingPower).toBe(30);
    expect(request.rotaryInfo).toBeNull();
    expect(request.points).toHaveLength(5);
    expect(request.points[0]).toEqual(request.points[4]);
    expect(mockStartFraming.mock.calls[0][1]).toBeUndefined();
    expect(deviceMaster.setField).not.toHaveBeenCalled();
    expect(deviceMaster.setGalvoParameters).not.toHaveBeenCalled();
  });

  test('closing the dialog while the start still waits on the machine: the red light never starts', async () => {
    mockGetAllLayers.mockReturnValue([makeLayer('beamgo')]);
    mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 200, 200)]);

    let machineReady = (_ok: boolean) => {};

    mockCheckDeviceStatus.mockReturnValueOnce(new Promise<boolean>((resolve) => (machineReady = resolve)));

    const manager = new FramingTaskManager({ ...PROMARK_DEVICE, model: 'fbg1' });
    const start = manager.startFraming(FramingType.Framing, { lowPower: 30 });

    for (let i = 0; i < 20 && !mockCheckDeviceStatus.mock.calls.length; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve));

    const stop = manager.stopFraming();

    machineReady(true);
    await Promise.all([start, stop]);

    expect(mockStopFraming).toHaveBeenCalled();
    expect(mockStartFraming).not.toHaveBeenCalled();
  });

  test.each([true, false])(
    'stopped, then started again at another power: only the second start counts (the first reaches the machine: %s)',
    async (firstReady) => {
      mockGetAllLayers.mockReturnValue([makeLayer('beamgo')]);
      mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 200, 200)]);

      const ready: Array<(ok: boolean) => void> = [];
      const waiting = async (count: number) => {
        for (let i = 0; i < 50 && ready.length < count; i += 1) await new Promise((resolve) => setTimeout(resolve));
      };

      mockCheckDeviceStatus.mockImplementation(() => new Promise<boolean>((resolve) => ready.push(resolve)));

      const manager = new FramingTaskManager({ ...PROMARK_DEVICE, model: 'fbg1' });
      const first = manager.startFraming(FramingType.Framing, { lowPower: 30 });

      await waiting(1);
      await manager.stopFraming();

      const second = manager.startFraming(FramingType.Framing, { lowPower: 5 });

      await waiting(2);
      ready[0](firstReady);
      await first;
      ready[1](true);
      await second;

      expect(mockStartFraming.mock.calls.map(([request]) => request.framingPower)).toEqual([5]);

      mockStopFraming.mockClear();
      await manager.stopFraming();
      expect(mockStopFraming).toHaveBeenCalledTimes(1);
    },
  );

  test('BeamGo tells the user why Swiftray refused to frame', async () => {
    mockGetAllLayers.mockReturnValue([makeLayer('beamgo')]);
    mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 200, 200)]);
    mockStartFraming.mockRejectedValueOnce(Object.assign(new Error('FIELD_MISMATCH'), { error: ['FIELD_MISMATCH'] }));

    const manager = new FramingTaskManager({ ...PROMARK_DEVICE, model: 'fbg1' });

    expect(await manager.startFraming(FramingType.Framing, { lowPower: 15 })).toBe(false);
    expect(mockPopUpError).toHaveBeenCalledWith({
      message: expect.stringContaining('field size other than 90 mm'),
    });
  });

  describe('Promark lens before every red light run', () => {
    const deviceMaster = jest.requireMock('@core/helpers/device-master');
    const field = { angle: 0, offsetX: 1, offsetY: 2 };
    const galvoParameters = {
      x: { bulge: 1, scale: 100, skew: 1, trapezoid: 1 },
      y: { bulge: 1, scale: 100, skew: 1, trapezoid: 1 },
    };

    beforeEach(() => {
      mockGetAllLayers.mockReturnValue([makeLayer('a')]);
      mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 50, 50)]);
    });

    test('sends the document lens with the red dot correction, every time', async () => {
      mockPromarkGet.mockReturnValue({
        field,
        galvoParameters,
        redDot: { offsetX: 0.5, offsetY: 0.5, scaleX: 1.1, scaleY: 0.9 },
      });

      const manager = new FramingTaskManager(PROMARK_DEVICE);

      await manager.startFraming(FramingType.Framing, {});
      expect(deviceMaster.setField).toHaveBeenCalledTimes(1);
      expect(deviceMaster.setField).toHaveBeenLastCalledWith(expect.any(Number), {
        angle: 0,
        offsetX: 1.5,
        offsetY: 2.5,
      });
      expect(deviceMaster.setGalvoParameters).toHaveBeenLastCalledWith({
        x: { ...galvoParameters.x, scale: expect.closeTo(110) },
        y: { ...galvoParameters.y, scale: expect.closeTo(90) },
      });
      expect(deviceMaster.setGalvoParameters.mock.invocationCallOrder[0]).toBeLessThan(
        mockStartFraming.mock.invocationCallOrder[0],
      );
      // the same lens goes along with the start, which Swiftray applies in that one request
      expect(mockStartFraming.mock.calls[0][1]).toEqual({
        field: { angle: 0, offsetX: 1.5, offsetY: 2.5 },
        galvoParameters: {
          x: { ...galvoParameters.x, scale: expect.closeTo(110) },
          y: { ...galvoParameters.y, scale: expect.closeTo(90) },
        },
        worksize: expect.any(Number),
      });

      // a second run sends it again rather than trusting what is on the machine
      await manager.stopFraming();
      await manager.startFraming(FramingType.Framing, {});
      expect(deviceMaster.setField).toHaveBeenCalledTimes(2);
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
    });

    test('sends the lens even without red dot parameters', async () => {
      mockPromarkGet.mockReturnValue({ field, galvoParameters });

      const manager = new FramingTaskManager(PROMARK_DEVICE);

      await manager.startFraming(FramingType.Framing, {});
      expect(deviceMaster.setField).toHaveBeenLastCalledWith(expect.any(Number), field);
      expect(deviceMaster.setGalvoParameters).toHaveBeenLastCalledWith(galvoParameters);
    });

    test('does not start the red light when the machine refuses the lens', async () => {
      mockPromarkGet.mockReturnValue({ field, galvoParameters });
      deviceMaster.setField.mockResolvedValueOnce({ error: 'LENS_REJECTED', success: false });

      const manager = new FramingTaskManager(PROMARK_DEVICE);

      expect(await manager.startFraming(FramingType.Framing, {})).toBe(false);
      expect(mockStartFraming).not.toHaveBeenCalled();
    });

    test('reports a start that Swiftray refused instead of throwing', async () => {
      mockPromarkGet.mockReturnValue({ field, galvoParameters });
      mockStartFraming.mockRejectedValueOnce(Object.assign(new Error('refused'), { error: ['JOB_RUNNING'] }));

      const manager = new FramingTaskManager(PROMARK_DEVICE);

      expect(await manager.startFraming(FramingType.Framing, {})).toBe(false);
    });

    test('resetPromarkParams takes the red dot correction back off', async () => {
      mockPromarkGet.mockReturnValue({
        field,
        galvoParameters,
        redDot: { offsetX: 0.5, offsetY: 0.5, scaleX: 1.1, scaleY: 0.9 },
      });

      const manager = new FramingTaskManager(PROMARK_DEVICE);

      await manager.resetPromarkParams();
      expect(deviceMaster.setField).toHaveBeenLastCalledWith(expect.any(Number), field);
      expect(deviceMaster.setGalvoParameters).toHaveBeenLastCalledWith(galvoParameters);
    });
  });

  test('hidden layer (display="none") is excluded from the frame extents', async () => {
    const visibleA = makeLayer('visA');
    const visibleB = makeLayer('visB');
    const hiddenC = makeLayer('hiddenC', 'none');

    mockGetAllLayers.mockReturnValue([visibleA, visibleB, hiddenC]);
    // getCoords calls getVisibleElementsAndBBoxes([layer]) once per *visible* layer.
    // The hidden layer is filtered by the display check before this mock is ever asked,
    // so we route by the layer that was passed in.
    mockGetVisibleElementsAndBBoxes.mockImplementation(([layer]: SVGGElement[]) => {
      if (layer === visibleA) return [bbox(100, 200, 50, 80)]; // right 150, bottom 280

      if (layer === visibleB) return [bbox(400, 100, 200, 60)]; // right 600, bottom 160

      if (layer === hiddenC) return [bbox(1000, 1000, 500, 500)]; // MUST NOT be counted

      return [];
    });

    const points = await runFramingAndGetPoints();

    // Union of A+B only: minX=100,minY=100,maxX=600,maxY=280 → ÷dpmm(10)
    expect(points[0]).toEqual([10, 10]); // [minX, minY]
    expect(points[1]).toEqual([60, 28]); // [maxX, maxY]

    // Proof the hidden layer was never even queried for its bbox.
    const queriedLayers = mockGetVisibleElementsAndBBoxes.mock.calls.map((c) => c[0][0]);

    expect(queriedLayers).toContain(visibleA);
    expect(queriedLayers).toContain(visibleB);
    expect(queriedLayers).not.toContain(hiddenC);
  });

  test('making the third layer visible expands the frame accordingly', async () => {
    const visibleA = makeLayer('visA');
    const visibleB = makeLayer('visB');
    const nowVisibleC = makeLayer('visC'); // no display="none" this time

    mockGetAllLayers.mockReturnValue([visibleA, visibleB, nowVisibleC]);
    mockGetVisibleElementsAndBBoxes.mockImplementation(([layer]: SVGGElement[]) => {
      if (layer === visibleA) return [bbox(100, 200, 50, 80)];

      if (layer === visibleB) return [bbox(400, 100, 200, 60)];

      if (layer === nowVisibleC) return [bbox(1000, 1000, 500, 500)]; // right 1500, bottom 1500

      return [];
    });

    const points = await runFramingAndGetPoints();

    // Union of A+B+C: minX=100,minY=100,maxX=1500,maxY=1500 → ÷10
    expect(points[0]).toEqual([10, 10]);
    expect(points[1]).toEqual([150, 150]);
  });

  test('exclusion is driven by the display attribute, not element absence (same scene, toggled)', async () => {
    const layerA = makeLayer('a');
    const layerToggle = makeLayer('toggle', 'none'); // starts hidden

    mockGetAllLayers.mockReturnValue([layerA, layerToggle]);
    mockGetVisibleElementsAndBBoxes.mockImplementation(([layer]: SVGGElement[]) => {
      if (layer === layerA) return [bbox(100, 100, 100, 100)]; // right/bottom 200

      if (layer === layerToggle) return [bbox(500, 500, 100, 100)]; // right/bottom 600

      return [];
    });

    // hidden → only A counts: [10,10]..[20,20]
    const hiddenManager = new FramingTaskManager(PROMARK_DEVICE);

    await hiddenManager.startFraming(FramingType.Framing, {});
    expect(mockStartFraming.mock.calls[0][0].points[1]).toEqual([20, 20]);

    // Toggle visible by removing the attribute — identical DOM elements otherwise.
    layerToggle.removeAttribute('display');
    mockStartFraming.mockClear();

    const shownManager = new FramingTaskManager(PROMARK_DEVICE);

    await shownManager.startFraming(FramingType.Framing, {});
    // now A+toggle: max becomes 600 → 60
    expect(mockStartFraming.mock.calls[0][0].points[1]).toEqual([60, 60]);
  });

  test('all layers hidden → no content, framing is treated as empty (never sent to device)', async () => {
    const hidden1 = makeLayer('h1', 'none');
    const hidden2 = makeLayer('h2', 'none');

    mockGetAllLayers.mockReturnValue([hidden1, hidden2]);
    mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 100, 100)]);

    const manager = new FramingTaskManager(PROMARK_DEVICE);
    const result = await manager.startFraming(FramingType.Framing, {});

    // getCoords leaves minX undefined → generateTaskPoints returns [] → isEmpty → returns false
    expect(result).toBe(false);
    expect(mockStartFraming).not.toHaveBeenCalled();
    // getVisibleElementsAndBBoxes never consulted because both layers were display-filtered
    expect(mockGetVisibleElementsAndBBoxes).not.toHaveBeenCalled();
    // user is told to add content first
    expect(mockOpenMessage).toHaveBeenCalledWith(expect.objectContaining({ key: 'no-element-to-frame' }));
  });

  test('layers with repeat === 0 are excluded even when visible', async () => {
    const active = makeLayer('active');
    const disabled = makeLayer('disabled'); // visible, but repeat 0

    mockGetAllLayers.mockReturnValue([active, disabled]);
    // getData(layer,'repeat'): 0 for the disabled layer, 1 for the active one
    mockGetData.mockImplementation((layer: SVGGElement) => (layer === disabled ? 0 : 1));
    mockGetVisibleElementsAndBBoxes.mockImplementation(([layer]: SVGGElement[]) => {
      if (layer === active) return [bbox(100, 100, 100, 100)]; // right/bottom 200

      if (layer === disabled) return [bbox(1000, 1000, 500, 500)];

      return [];
    });

    const points = await runFramingAndGetPoints();

    // only the active layer counts → [10,10]..[20,20]
    expect(points[0]).toEqual([10, 10]);
    expect(points[1]).toEqual([20, 20]);
    expect(mockGetVisibleElementsAndBBoxes.mock.calls.map((c) => c[0][0])).not.toContain(disabled);
  });

  test('extents are clamped to the workarea bounds', async () => {
    const layer = makeLayer('overflow');

    mockGetAllLayers.mockReturnValue([layer]);
    // bbox reaching negative minX and past workarea width(3000)/maxY(2100)
    mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(-50, -30, 4000, 3000)]);

    const points = await runFramingAndGetPoints();

    // minX clamped to 0, minY clamped to workareaMinY(0); maxX clamped to 3000, maxY to 2100.
    // ÷dpmm(10): [0,0]..[300,210]
    expect(points[0]).toEqual([0, 0]);
    expect(points[1]).toEqual([300, 210]);
  });

  test('empty g elements with zero size are ignored (g && 0x0 guard)', async () => {
    const layer = makeLayer('mixed');

    mockGetAllLayers.mockReturnValue([layer]);
    mockGetVisibleElementsAndBBoxes.mockReturnValue([
      bbox(0, 0, 0, 0, 'g'), // empty group — must be skipped
      bbox(100, 100, 100, 100, 'rect'), // real content
    ]);

    const points = await runFramingAndGetPoints();

    // Only the rect counts: [10,10]..[20,20]. If the 0x0 g were counted, minX/minY would be 0.
    expect(points[0]).toEqual([10, 10]);
    expect(points[1]).toEqual([20, 20]);
  });
});

describe('framing.ts — Promark rotary red light keeps going until stopped', () => {
  const { getReport: mockGetReport } = jest.requireMock('@core/helpers/device-master');
  const RUNNING = { st_id: 16 };
  const COMPLETED = { st_id: 64 };
  const ABORTED = { st_id: 128 };
  // rotary axis at y = 50mm, splits of 20mm: the scene below (y 10..90mm) spans 4 splits
  const rotaryInfo = { useAAxis: false, y: 50, yOverlap: 0, yRatio: 1, ySplit: 20 };

  const start = async (onStatus = jest.fn(), loop = true) => {
    const manager = new FramingTaskManager(PROMARK_DEVICE);

    manager.on('status-change', onStatus);
    await manager.startFraming(FramingType.RotateFraming, { loop });

    return manager;
  };

  /** one polling step: the timer, then the report and whatever it leads to */
  const poll = async (ms = 300) => {
    await jest.advanceTimersByTimeAsync(ms);
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockConvertVariableText.mockResolvedValue(jest.fn());
    mockHasVariableText.mockReturnValue(false);
    mockGetData.mockReturnValue(1);
    mockGetRotaryInfo.mockReturnValue(rotaryInfo);
    mockGetAddOnInfo.mockReturnValue({ redLight: false });
    mockCheckDeviceStatus.mockResolvedValue(true);
    mockPromarkGet.mockReturnValue({ redDot: null });
    mockGetAllLayers.mockReturnValue([makeLayer('a')]);
    mockGetVisibleElementsAndBBoxes.mockReturnValue([bbox(100, 100, 200, 800)]);
    mockGetReport.mockResolvedValue(RUNNING);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('with a Swiftray that repeats the round itself', () => {
    beforeEach(() => {
      mockStartFraming.mockResolvedValue({ loop: true, success: true });
      mockStopFraming.mockResolvedValue({ finishing: false, success: true });
      mockSetFramingLoop.mockImplementation(async (loop: boolean) => ({ loop, success: true }));
    });

    test('asks for the repeating once and sends no further round', async () => {
      const onStatus = jest.fn();

      await start(onStatus);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStartFraming.mock.calls[0][0]).toEqual(expect.objectContaining({ loop: true, rotaryInfo }));

      await poll(3000);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true]]);

      // the job is only over when Swiftray ended it
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('a stop leaves the choice to Swiftray; cut right away, the run is over at once', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      await manager.stopFraming();
      expect(mockStopFraming.mock.calls).toEqual([[{ finishRoundWithinMs: 2000 }]]);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('a stop that Swiftray turns into finishing the round waits for the job to complete', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      mockStopFraming.mockResolvedValue({ finishing: true, success: true });

      let stopped = false;
      const stopping = manager.stopFraming().then(() => {
        stopped = true;
      });

      await poll();
      expect(stopped).toBe(false);
      expect(onStatus.mock.calls).toEqual([[true]]);
      expect(mockOpenMessage).toHaveBeenLastCalledWith(
        expect.objectContaining({ content: 'Finishing the current round...', duration: 0 }),
      );

      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      await stopping;
      expect(stopped).toBe(true);
      expect(mockStopFraming).toHaveBeenCalledTimes(1);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('asking again while it waits for the round cuts it right away', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      mockStopFraming.mockResolvedValue({ finishing: true, success: true });

      const first = manager.stopFraming();

      await poll();
      await manager.stopFraming();
      await first;
      expect(mockStopFraming.mock.calls).toEqual([[{ finishRoundWithinMs: 2000 }], []]);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('without repeat, one round is asked for and the run ends with it', async () => {
      const onStatus = jest.fn();

      mockStartFraming.mockResolvedValue({ success: true });
      await start(onStatus, false);
      expect(mockStartFraming.mock.calls[0][0]).toEqual(expect.objectContaining({ loop: false }));
      await poll();
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStopFraming).not.toHaveBeenCalled();
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('repeat turned on during a round is passed on, and Swiftray then does the repeating', async () => {
      mockStartFraming.mockResolvedValue({ success: true });

      const manager = await start(jest.fn(), false);

      await poll();
      manager.setLoop(true);
      await poll();
      expect(mockSetFramingLoop.mock.calls).toEqual([[true]]);

      await poll(3000);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
    });

    test('repeat turned off during a round lets that round finish and ends the run', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      manager.setLoop(false);
      await poll();
      expect(mockSetFramingLoop.mock.calls).toEqual([[false]]);
      expect(onStatus.mock.calls).toEqual([[true]]);

      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStopFraming).not.toHaveBeenCalled();
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('repeat turned on too late for Swiftray to go on is carried on from here', async () => {
      mockStartFraming.mockResolvedValue({ success: true });

      const manager = await start(jest.fn(), false);

      await poll();
      // the round was over on Swiftray's side by the time the request came
      mockSetFramingLoop.mockResolvedValue({ loop: false, success: true });
      manager.setLoop(true);
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
      expect(mockStartFraming.mock.calls[1][0]).toEqual(expect.objectContaining({ loop: true }));
    });
  });

  describe('with a Swiftray that runs one round per request', () => {
    beforeEach(() => {
      mockStartFraming.mockResolvedValue(undefined);
      mockStopFraming.mockResolvedValue(undefined);
      mockSetFramingLoop.mockResolvedValue(undefined);
    });

    test('no round is sent while a stop is on its way', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);
      let answer: (res: unknown) => void = () => {};

      await poll();
      mockStopFraming.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );

      const stopping = manager.stopFraming();

      // the round completes before the stop is answered
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);

      answer(undefined);
      await expect(stopping).resolves.toBeUndefined();
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(onStatus).toHaveBeenLastCalledWith(false);
    });

    test('starts the next round when one completes, with the same request', async () => {
      const onStatus = jest.fn();

      await start(onStatus);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStartFraming.mock.calls[0][0].rotaryInfo).toEqual(rotaryInfo);

      await poll(); // running
      expect(mockStartFraming).toHaveBeenCalledTimes(1);

      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
      expect(mockStartFraming.mock.calls[1]).toEqual(mockStartFraming.mock.calls[0]);

      // the "completed" still reported right after the restart is the previous round's
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(2);

      mockGetReport.mockResolvedValue(RUNNING);
      await poll();
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(3);
      expect(onStatus.mock.calls).toEqual([[true]]);
    });

    test('a round that is never seen running still counts as completed after a while', async () => {
      await start();
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll(1200);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      await poll(600);
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
    });

    test('an aborted run ends without another round', async () => {
      const onStatus = jest.fn();

      await start(onStatus);
      await poll();
      mockGetReport.mockResolvedValue(ABORTED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('a stop always cuts the round right away', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      await manager.stopFraming();
      expect(mockStopFraming).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);

      mockGetReport.mockResolvedValue(COMPLETED);
      await poll(3000);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
    });

    test('repeat turned on during a round makes it go on to the next one', async () => {
      const manager = await start(jest.fn(), false);

      await poll();
      manager.setLoop(true);
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
    });

    test('a stop while the next round is being requested is repeated once the request went through', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll(2700);

      let started: () => void = () => {};

      mockStartFraming.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          started = resolve;
        }),
      );
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll(); // the round completed, the next one is on its way
      expect(mockStartFraming).toHaveBeenCalledTimes(2);

      await manager.stopFraming();
      expect(onStatus.mock.calls).toEqual([[true], [false]]);

      started();
      await poll();
      // the first stop may have come before the round existed
      expect(mockStopFraming).toHaveBeenCalledTimes(2);
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
    });
  });

  describe('when something goes wrong', () => {
    let consoleError: jest.SpyInstance;

    beforeEach(() => {
      consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
      mockStartFraming.mockResolvedValue({ loop: true, success: true });
      mockStopFraming.mockResolvedValue({ finishing: false, success: true });
      mockSetFramingLoop.mockImplementation(async (loop: boolean) => ({ loop, success: true }));
    });

    afterEach(() => {
      consoleError.mockRestore();
    });

    test('a stop whose request fails is sent again as a plain stop, and the run ends', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      mockStopFraming.mockRejectedValueOnce(new Error('no answer'));
      await manager.stopFraming();
      expect(mockStopFraming.mock.calls).toEqual([[{ finishRoundWithinMs: 2000 }], []]);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });

    test('a stop waiting for the round is released when the job is aborted instead', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      mockStopFraming.mockResolvedValue({ finishing: true, success: true });

      let stopped = false;
      const stopping = manager.stopFraming().then(() => {
        stopped = true;
      });

      await poll();
      expect(stopped).toBe(false);

      mockGetReport.mockResolvedValue(ABORTED);
      await poll();
      await stopping;
      expect(stopped).toBe(true);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
      expect(mockCloseMessage).toHaveBeenCalled();
    });

    test('Swiftray going away ends the run and the watching', async () => {
      const onStatus = jest.fn();

      await start(onStatus);
      await poll();

      const onDisconnected = mockSwiftrayOn.mock.calls.find(([event]) => event === 'disconnected')?.[1];

      expect(onDisconnected).toEqual(expect.any(Function));
      onDisconnected();
      expect(onStatus.mock.calls).toEqual([[true], [false]]);

      mockGetReport.mockClear();
      await poll(3000);
      expect(mockGetReport).not.toHaveBeenCalled();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
    });

    test('a stop waiting for the round is released when Swiftray goes away', async () => {
      const manager = await start();

      await poll();
      mockStopFraming.mockResolvedValue({ finishing: true, success: true });

      const stopping = manager.stopFraming();

      await poll();
      mockSwiftrayOn.mock.calls.find(([event]) => event === 'disconnected')?.[1]();
      await expect(stopping).resolves.toBeUndefined();
    });

    test('a report that cannot be read is asked for again, the run goes on', async () => {
      const onStatus = jest.fn();

      await start(onStatus);
      mockGetReport.mockRejectedValueOnce(new Error('timeout'));
      await poll();
      expect(onStatus.mock.calls).toEqual([[true]]);

      mockGetReport.mockClear();
      await poll();
      expect(mockGetReport).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true]]);
    });

    test('a next round that Swiftray refuses ends the run', async () => {
      const onStatus = jest.fn();

      // a Swiftray that runs one round per request
      mockStartFraming.mockResolvedValue(undefined);
      await start(onStatus);
      await poll();

      mockStartFraming.mockRejectedValueOnce(new Error('Job already running'));
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);

      await poll(3000);
      expect(mockStartFraming).toHaveBeenCalledTimes(2);
    });

    test('a stop during the start request is sent again after it, and no round is watched', async () => {
      const onStatus = jest.fn();
      const manager = new FramingTaskManager(PROMARK_DEVICE);
      let started: (res: unknown) => void = () => {};

      manager.on('status-change', onStatus);
      mockStartFraming.mockReturnValueOnce(
        new Promise((resolve) => {
          started = resolve;
        }),
      );

      const starting = manager.startFraming(FramingType.RotateFraming, { loop: true });

      await poll();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);

      await manager.stopFraming();
      expect(mockStopFraming.mock.calls).toEqual([[]]);

      started({ loop: true, success: true });
      await expect(starting).resolves.toBe(false);
      expect(mockStopFraming.mock.calls).toEqual([[], []]);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);

      mockGetReport.mockClear();
      await poll(3000);
      expect(mockGetReport).not.toHaveBeenCalled();
    });

    test('a rotary run that was stopped does not decide how a later plain red light is stopped', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      await manager.stopFraming();
      mockStopFraming.mockClear();
      mockSetFramingLoop.mockClear();

      // would be taken for "the round is about to end" if the option were sent
      mockStopFraming.mockResolvedValue({ finishing: true, success: true });
      await manager.startFraming(FramingType.RotateAxis, { loop: true });
      manager.setLoop(false);
      await poll();
      expect(mockSetFramingLoop).not.toHaveBeenCalled();

      await manager.stopFraming();
      expect(mockStopFraming.mock.calls).toEqual([[]]);
      expect(onStatus.mock.calls).toEqual([[true], [false], [true], [false]]);
    });

    test('repeating changed while a stop waits for the round is not passed on', async () => {
      const manager = await start();

      await poll();
      mockStopFraming.mockResolvedValue({ finishing: true, success: true });

      const stopping = manager.stopFraming();

      await poll();
      manager.setLoop(false);
      manager.setLoop(true);
      await poll();
      expect(mockSetFramingLoop).not.toHaveBeenCalled();

      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      await expect(stopping).resolves.toBeUndefined();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
    });

    test('a second stop before the first is answered cuts right away, and the late answer changes nothing', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);
      let answer: (res: unknown) => void = () => {};

      await poll();
      mockStopFraming.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );

      const first = manager.stopFraming();

      await poll(0);

      // e.g. the shortcut pressed twice: the second one is not another "finish the round"
      await manager.stopFraming();
      expect(mockStopFraming.mock.calls).toEqual([[{ finishRoundWithinMs: 2000 }], []]);
      expect(onStatus).toHaveBeenLastCalledWith(false);

      // a run started since then belongs to itself
      await manager.startFraming(FramingType.RotateFraming, { loop: true });
      expect(onStatus).toHaveBeenLastCalledWith(true);

      answer({ finishing: true, success: true });
      await expect(first).resolves.toBeUndefined();
      await poll();
      expect(onStatus).toHaveBeenLastCalledWith(true);
      expect(mockStopFraming).toHaveBeenCalledTimes(2);
      expect(mockOpenMessage).not.toHaveBeenCalledWith(
        expect.objectContaining({ content: 'Finishing the current round...' }),
      );
    });

    test('repeating changed before a stop is answered is not passed on either', async () => {
      const manager = await start();
      let answer: (res: unknown) => void = () => {};

      await poll();
      mockStopFraming.mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );

      const stopping = manager.stopFraming();

      await poll();
      // off and on again: passed on, the second one would set the job going again
      manager.setLoop(false);
      manager.setLoop(true);
      await poll();
      expect(mockSetFramingLoop).not.toHaveBeenCalled();

      answer({ finishing: true, success: true });
      await poll();
      mockGetReport.mockResolvedValue(COMPLETED);
      await poll();
      await expect(stopping).resolves.toBeUndefined();
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
    });

    test('repeating turned off while the frame is being prepared starts a single round', async () => {
      const manager = new FramingTaskManager(PROMARK_DEVICE);
      let prepared: (revert: () => void) => void = () => {};

      // variable text is converted before the frame is measured, which takes a while
      mockHasVariableText.mockReturnValue(true);
      mockConvertVariableText.mockReturnValueOnce(
        new Promise((resolve) => {
          prepared = resolve;
        }),
      );

      const starting = manager.startFraming(FramingType.RotateFraming, { loop: true });

      await poll();
      expect(mockStartFraming).not.toHaveBeenCalled();
      manager.setLoop(false);

      prepared(jest.fn());
      await expect(starting).resolves.toBe(true);
      expect(mockStartFraming).toHaveBeenCalledTimes(1);
      expect(mockStartFraming.mock.calls[0][0]).toEqual(expect.objectContaining({ loop: false }));
    });

    test('repeating turned off while the start request is on its way is passed on after it', async () => {
      const manager = new FramingTaskManager(PROMARK_DEVICE);
      let started: (res: unknown) => void = () => {};

      mockStartFraming.mockReturnValueOnce(
        new Promise((resolve) => {
          started = resolve;
        }),
      );

      const starting = manager.startFraming(FramingType.RotateFraming, { loop: true });

      await poll();
      manager.setLoop(false);
      expect(mockSetFramingLoop).not.toHaveBeenCalled();

      started({ loop: true, success: true });
      await expect(starting).resolves.toBe(true);
      await poll();
      expect(mockSetFramingLoop.mock.calls).toEqual([[false]]);
    });

    test('a failed change of repeating leaves the run as it is', async () => {
      const onStatus = jest.fn();
      const manager = await start(onStatus);

      await poll();
      mockSetFramingLoop.mockRejectedValue(new Error('no answer'));
      manager.setLoop(false);
      await poll();
      expect(onStatus.mock.calls).toEqual([[true]]);
      expect(mockStopFraming).not.toHaveBeenCalled();

      // Swiftray was never told, so it keeps repeating until it is stopped
      await manager.stopFraming();
      expect(mockStopFraming).toHaveBeenCalledTimes(1);
      expect(onStatus.mock.calls).toEqual([[true], [false]]);
    });
  });

  test('the red light without rotation is started once and left to Swiftray to loop', async () => {
    mockStartFraming.mockResolvedValue(undefined);
    await (async () => {
      const manager = new FramingTaskManager(PROMARK_DEVICE);

      await manager.startFraming(FramingType.RotateAxis, {});
    })();
    expect(mockStartFraming.mock.calls[0][0].rotaryInfo).toBeNull();
    mockGetReport.mockClear();
    mockGetReport.mockResolvedValue(COMPLETED);
    await poll(3000);
    expect(mockGetReport).not.toHaveBeenCalled();
    expect(mockStartFraming).toHaveBeenCalledTimes(1);
  });
});
