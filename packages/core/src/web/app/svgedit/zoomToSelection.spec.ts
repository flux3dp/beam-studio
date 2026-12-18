import workareaManager from '@core/app/svgedit/workarea';
import { getScreenDpmm } from '@core/helpers/screenDpmm';

import zoomToSelection, { zoomAroundSelection } from './zoomToSelection';

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockGetSelectedElements(),
}));

const mockGetBBoxFromElements = jest.fn();

jest.mock('@core/app/svgedit/utils/getBBox', () => ({
  getBBoxFromElements: (...args: unknown[]) => mockGetBBoxFromElements(...args),
}));

jest.mock('@core/helpers/screenDpmm', () => ({ getScreenDpmm: jest.fn() }));

const setUpDom = (width: number, height: number, controlsTop = height - 64) => {
  document.body.innerHTML = `
    <div id="workarea-container">
      <div id="workarea">
        <div id="svgcanvas"><svg id="svgroot"><svg id="svgcontent" /></svg></div>
      </div>
      <div data-canvas-obstacle></div>
    </div>`;

  const container = document.getElementById('workarea-container')!;
  const workarea = document.getElementById('workarea')!;

  for (const el of [container, workarea]) {
    Object.defineProperty(el, 'clientWidth', { value: width });
    Object.defineProperty(el, 'clientHeight', { value: height });
  }

  jest
    .spyOn(container.querySelector('[data-canvas-obstacle]')!, 'getBoundingClientRect')
    .mockReturnValue({ height: 40, top: controlsTop, width: 200 } as DOMRect);

  return workarea;
};

describe('zoomToSelection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getScreenDpmm).mockReturnValue(96 / 25.4);
    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
    workareaManager.zoomRatio = 1;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it.each([96 / 25.4, 5])('caps a 50.6 × 25.2 mm corner selection at 200%% at %f px/mm', (density) => {
    const area = setUpDom(960, 700);

    jest.mocked(getScreenDpmm).mockReturnValue(density);
    mockGetBBoxFromElements.mockReturnValue({ height: 252, width: 506, x: 10, y: 20 });

    zoomToSelection();

    expect(mockGetBBoxFromElements).toHaveBeenCalledWith(expect.any(Array), {
      ignoreRotation: false,
      withStroke: true,
    });

    const zoom = (2 * density) / 10;

    expect(workareaManager.zoomRatio).toBeCloseTo(zoom);
    expect(area.scrollLeft).toBeCloseTo((workareaManager.width + 263) * zoom - 480);
    expect(area.scrollTop).toBeCloseTo((workareaManager.height + 146) * zoom - 318);
  });

  it('fits a large selection inside the inset area and centres it', () => {
    const area = setUpDom(1000, 800);

    mockGetBBoxFromElements.mockReturnValue({ height: 5000, width: 10000, x: 0, y: 0 });

    zoomToSelection();

    const zoom = 888 / 10000;

    expect(workareaManager.zoomRatio).toBe(zoom);
    expect(area.scrollLeft).toBeCloseTo((workareaManager.width + 5000) * zoom - 500);
    expect(area.scrollTop).toBeCloseTo((workareaManager.height + 2500) * zoom - 368);
  });

  it('fits a vertical line above wrapped controls in a narrow viewport', () => {
    setUpDom(360, 640, 480);
    mockGetBBoxFromElements.mockReturnValue({ height: 5000, width: 0, x: 0, y: 0 });

    zoomToSelection();

    expect(workareaManager.zoomRatio).toBe((480 - 2 * 48) / 5000);
  });

  it('leaves room for the rulers', () => {
    const area = setUpDom(1000, 800);
    const ruler = document.createElement('div');

    ruler.id = 'ruler_y';
    area.before(ruler);
    jest.spyOn(ruler, 'getBoundingClientRect').mockReturnValue({ width: 15 } as DOMRect);
    mockGetBBoxFromElements.mockReturnValue({ height: 5000, width: 10000, x: 0, y: 0 });

    zoomToSelection();

    expect(workareaManager.zoomRatio).toBe((888 - 15) / 10000);
  });

  it('keeps explicit levels and the selected centre, including zooming past the fit level', () => {
    const area = setUpDom(1000, 800);

    mockGetBBoxFromElements.mockReturnValue({ height: 252, width: 506, x: 10, y: 20 });

    for (const zoom of [0.3, 0.4, 2, 0.25]) {
      zoomAroundSelection(zoom);

      expect(workareaManager.zoomRatio).toBe(zoom);
      expect(area.scrollLeft).toBeCloseTo((workareaManager.width + 263) * zoom - 500);
      expect(area.scrollTop).toBeCloseTo((workareaManager.height + 146) * zoom - 368);
    }
  });

  it('does nothing without a selection or a measurable box, and leaves ordinary zoom available', () => {
    const area = setUpDom(1000, 800);
    const zoom = jest.spyOn(workareaManager, 'zoom');

    mockGetSelectedElements.mockReturnValue([]);
    zoomToSelection();

    mockGetSelectedElements.mockReturnValue([document.createElementNS('http://www.w3.org/2000/svg', 'rect')]);
    mockGetBBoxFromElements.mockReturnValue({ height: 0, width: 0, x: 0, y: 0 });
    zoomToSelection();

    expect(zoom).not.toHaveBeenCalled();
    zoomAroundSelection(1.5);
    expect(area.scrollLeft).toBe(250);
    expect(area.scrollTop).toBe(200);
  });
});
