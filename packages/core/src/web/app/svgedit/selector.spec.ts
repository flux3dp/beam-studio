import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

jest.mock('@core/app/components/beambox/RightPanel/contexts/ObjectPanelController', () => ({
  __esModule: true,
  default: { getDimensionValues: jest.fn(() => ({})) },
}));
jest.mock('@core/app/components/beambox/RightPanel/DimensionPanel/utils', () => ({ getValue: jest.fn(() => 10) }));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: jest.fn(() => false) }));
jest.mock('../stores/canvas/utils/mouseMode', () => ({ getMouseMode: jest.fn() }));
jest.mock('../stores/storageStore', () => ({ getStorage: jest.fn() }));
jest.mock('./text/textedit/getters', () => ({ getIsVertical: jest.fn(), isFitText: jest.fn() }));
jest.mock('./transform/rotation', () => ({ getRotationAngle: jest.fn() }));
jest.mock('./transform/transformlist', () => ({ getTransformList: jest.fn() }));
jest.mock('./utils/getBBox', () => ({
  getBBox: jest.fn(() => ({ height: 10, width: 100, x: 0, y: 0 })),
  getBBoxFromElements: jest.fn(),
}));
jest.mock('./workarea', () => ({ zoomRatio: 1 }));

import selector, { Selector, SelectorManager } from './selector';

describe('SelectorManager zoom updates', () => {
  test('coalesces zoom events into one microtask without adding listeners on reinitialization', async () => {
    const svgRoot = document.createElementNS(window.svgedit.NS.SVG, 'svg');

    document.body.appendChild(svgRoot);
    selector.init({ svgRoot: () => svgRoot });

    const manager = new SelectorManager();
    const handleZoomChange = jest.spyOn(manager, 'handleZoomChange').mockImplementation();
    const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');

    canvasEventEmitter.emit('zoom-changed');
    canvasEventEmitter.emit('zoom-changed');
    expect(handleZoomChange).not.toHaveBeenCalled();

    await Promise.resolve();
    expect(handleZoomChange).toHaveBeenCalledTimes(1);

    manager.initGroup();
    canvasEventEmitter.emit('zoom-changed');
    canvasEventEmitter.emit('zoom-changed');
    await Promise.resolve();
    expect(handleZoomChange).toHaveBeenCalledTimes(2);

    svgRoot.remove();
  });
});

describe('Selector dimension label', () => {
  // label background: text width 100 + 8px on each side
  const rectW = 116;
  let workarea: HTMLDivElement;
  const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

  const setUp = (dimension: { angle: number; height: number; width: number; x: number; y: number }, ctm = identity) => {
    const instance = Object.create(Selector.prototype) as any;

    instance.generateGripGroup();
    instance.gripsGroup.getScreenCTM = () => ctm;
    instance.dimension = dimension;
    instance.updateDimensionInfo();

    return {
      bgX: Number(instance.dimensionBG.getAttribute('x')),
      bgY: Number(instance.dimensionBG.getAttribute('y')),
      x: Number(instance.dimensionInfo.getAttribute('x')),
      y: Number(instance.dimensionInfo.getAttribute('y')),
    };
  };

  beforeEach(() => {
    workarea = document.createElement('div');
    workarea.id = 'workarea';
    workarea.getBoundingClientRect = () => ({ bottom: 800, left: 0, right: 400, top: 0 }) as DOMRect;
    document.body.appendChild(workarea);
  });

  afterEach(() => {
    workarea.remove();
  });

  test('moves a label that would be cut off by the left edge into view', () => {
    const { bgX, x, y } = setUp({ angle: 0, height: 20, width: 20, x: 0, y: 100 });

    expect(x).toBe(rectW / 2 + 8);
    expect(bgX).toBe(8);
    expect(y).toBe(75);
  });

  test('moves a label that would be cut off by the right edge into view', () => {
    const { x } = setUp({ angle: 0, height: 20, width: 20, x: 380, y: 100 });

    expect(x).toBe(400 - 8 - rectW / 2);
  });

  test('keeps a label that already fits centred on the object', () => {
    const { x, y } = setUp({ angle: 0, height: 20, width: 20, x: 190, y: 100 });

    expect(x).toBe(200);
    expect(y).toBe(75);
  });

  test('moves a quarter-turned label along the object edge', () => {
    // the selector is turned 90 degrees: local y runs to the screen's left
    const ctm = { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 };
    const { x, y } = setUp({ angle: 90, height: 20, width: 20, x: 100, y: -20 }, ctm);

    expect(x).toBe(75);
    // screen x of the label centre is -y; it starts at 10 (cut off on the left) and now starts 8px from the edge
    expect(-y - rectW / 2).toBe(8);
  });
});
