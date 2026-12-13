import { queryRequired } from '@mocks/queryRequired';

const mockGetState = jest.fn();

jest.mock('@core/app/stores/documentStore', () => ({
  useDocumentStore: {
    getState: () => mockGetState(),
    subscribe: () => jest.fn(),
  },
}));

import { LayerModule, type LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import presprayArea from './prespray-area';

const mockGetWidth = jest.fn();
const mockGetHeight = jest.fn();
const mockGetExpansion = jest.fn();
const mockGetMinY = jest.fn();
const mockGetModel = jest.fn();
const mockGetBoundary = jest.fn();
const mockGetZoomRatio = jest.fn();

jest.mock('@core/app/svgedit/workarea', () => ({
  get boundary() {
    return mockGetBoundary();
  },
  get expansion() {
    return mockGetExpansion();
  },
  get height() {
    return mockGetHeight();
  },
  get minY() {
    return mockGetMinY();
  },
  get model() {
    return mockGetModel();
  },
  get modelHeight() {
    return mockGetHeight();
  },
  get width() {
    return mockGetWidth();
  },
  get zoomRatio() {
    return mockGetZoomRatio();
  },
}));

const mockAddCommandToHistory = jest.fn();

jest.mock('@core/app/svgedit/history/undoManager', () => ({
  addCommandToHistory: (...args) => mockAddCommandToHistory(...args),
}));

const mockHasModuleLayer = jest.fn();

jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  hasModuleLayer: (...args) => mockHasModuleLayer(...args),
}));

const setHasModuleLayer = (value: LayerModuleType | null) => {
  if (value === null) {
    mockHasModuleLayer.mockReturnValue(false);
  } else {
    mockHasModuleLayer.mockImplementation((modules: LayerModuleType[]) => modules.includes(value));
  }
};
const mockRequestAnimationFrame = jest.fn();

describe('test canvas/prespray-area', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockGetWidth.mockReturnValue(4300);
    mockGetHeight.mockReturnValue(4000);
    mockGetMinY.mockReturnValue(0);
    mockGetBoundary.mockReturnValue({ maxX: 4300, maxY: 4000, minX: 0, minY: 0 });
    mockGetModel.mockReturnValue('ado1');
    mockGetExpansion.mockReturnValue([0, 0]);
    mockGetZoomRatio.mockReturnValue(1);
    mockRequestAnimationFrame.mockImplementation((cb) => cb());
    mockGetState.mockReturnValue({
      'enable-4c-prespray-area': true,
      'enable-job-origin': false,
      rotary_mode: false,
    });
    mockHasModuleLayer.mockReturnValue(false);
    window.requestAnimationFrame = mockRequestAnimationFrame;
    document.body.innerHTML = '<svg id="fixedSizeSvg"></svg>';
    setHasModuleLayer(LayerModule.PRINTER);
  });

  test('generate prespray area for PRINTER', () => {
    presprayArea.generatePresprayArea();
    expect(queryRequired(document, '#fixedSizeSvg').innerHTML).toMatchSnapshot();
    expect(document.getElementById('presprayAreaImage')).not.toBeNull();
    expect(document.getElementById('presprayAreaRect')).not.toBeNull();
    expect(queryRequired(document, '#presprayAreaImage').getAttribute('display')).not.toBe('none');
    expect(queryRequired(document, '#presprayAreaRect').getAttribute('display')).toBe('none');
  });

  test('generate prespray area for PRINTER_4C', () => {
    mockGetModel.mockReturnValue('fbm2');
    setHasModuleLayer(LayerModule.PRINTER_4C);
    mockGetState.mockReturnValue({
      'enable-4c-prespray-area': true,
      'enable-job-origin': false,
      rotary_mode: false,
    });
    presprayArea.generatePresprayArea();
    expect(document.getElementById('presprayAreaImage')).not.toBeNull();
    expect(document.getElementById('presprayAreaRect')).not.toBeNull();
    expect(queryRequired(document, '#presprayAreaImage').getAttribute('display')).toBe('none');
    expect(queryRequired(document, '#presprayAreaRect').getAttribute('display')).not.toBe('none');
  });

  test('hide prespray area when rotary mode is on', () => {
    mockGetState.mockReturnValue({
      'enable-4c-prespray-area': true,
      'enable-job-origin': false,
      rotary_mode: true,
    });
    presprayArea.generatePresprayArea();
    expect(document.getElementById('presprayAreaImage')).not.toBeNull();
    expect(document.getElementById('presprayAreaRect')).not.toBeNull();
    expect(queryRequired(document, '#presprayAreaImage').getAttribute('display')).toBe('none');
    expect(queryRequired(document, '#presprayAreaRect').getAttribute('display')).toBe('none');
  });

  test('toggle prespray area', () => {
    presprayArea.generatePresprayArea();
    expect(document.getElementById('presprayAreaImage')).not.toBeNull();
    expect(document.getElementById('presprayAreaRect')).not.toBeNull();
    setHasModuleLayer(null);
    presprayArea.togglePresprayArea();
    expect(queryRequired(document, '#presprayAreaImage').getAttribute('display')).toBe('none');
    expect(queryRequired(document, '#presprayAreaRect').getAttribute('display')).toBe('none');
  });

  test('checkMouseTarget', () => {
    presprayArea.generatePresprayArea();

    const imageTarget = queryRequired(document, '#presprayAreaImage');
    const rectTarget = queryRequired(document, '#presprayAreaRect');

    expect(presprayArea.checkMouseTarget(imageTarget)).toBe(true);
    expect(presprayArea.checkMouseTarget(rectTarget)).toBe(true);

    const otherTarget = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    expect(presprayArea.checkMouseTarget(otherTarget)).toBe(false);
  });

  test('drag prespray area for PRINTER (free movement)', () => {
    presprayArea.generatePresprayArea();
    expect(presprayArea.getPosition()).toEqual({ h: 300, w: 300, x: 4000, y: 2400 });
    presprayArea.startDrag();
    presprayArea.drag(-1000, -1000);
    expect(presprayArea.getPosition()).toEqual({ h: 300, w: 300, x: 3000, y: 1400 });
    presprayArea.drag(-3000, -3000);
    expect(presprayArea.getPosition()).toEqual({ h: 300, w: 300, x: 1000, y: 0 });
    presprayArea.startDrag();
    presprayArea.drag(100, 100);
    expect(presprayArea.getPosition()).toEqual({ h: 300, w: 300, x: 1100, y: 100 });
    presprayArea.drag(10000, 10000);
    expect(presprayArea.getPosition()).toEqual({ h: 300, w: 300, x: 4000, y: 3700 });
    presprayArea.endDrag();
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  test('drag prespray area for PRINTER_4C (horizontal only)', () => {
    setHasModuleLayer(LayerModule.PRINTER_4C);
    mockGetModel.mockReturnValue('fbm2');
    mockGetState.mockReturnValue({
      'enable-4c-prespray-area': true,
      'enable-job-origin': false,
      rotary_mode: false,
    });
    document.body.innerHTML = '<svg id="fixedSizeSvg"></svg>';
    presprayArea.generatePresprayArea();
    expect(presprayArea.getPosition()).toEqual({ h: 0, w: 103, x: 0, y: 0 });
    presprayArea.startDrag();
    presprayArea.drag(-1000, -1000);
    // Y should remain at 0 for PRINTER_4C
    expect(presprayArea.getPosition()).toEqual({ h: 0, w: 103, x: 0, y: 0 });
    presprayArea.drag(-3000, -3000);
    expect(presprayArea.getPosition()).toEqual({ h: 0, w: 103, x: 0, y: 0 });
    presprayArea.startDrag();
    presprayArea.drag(100, 100);
    // Y should still remain at 0
    expect(presprayArea.getPosition()).toEqual({ h: 0, w: 103, x: 100, y: 0 });
    presprayArea.drag(10000, 10000);
    expect(presprayArea.getPosition()).toEqual({ h: 0, w: 103, x: 4197, y: 0 });
    presprayArea.endDrag();
    expect(mockAddCommandToHistory).toHaveBeenCalledTimes(1);
  });

  describe('print icon of the PRINTER_4C area', () => {
    beforeEach(() => {
      setHasModuleLayer(LayerModule.PRINTER_4C);
      mockGetModel.mockReturnValue('fbm2');
    });

    test('draws the layer print icon in the area, above its label', () => {
      presprayArea.generatePresprayArea();

      const container = queryRequired(document, '#presprayAreaRect');
      const icon = queryRequired(document, '#presprayAreaIcon');
      const text = queryRequired(container, 'text');

      expect(icon.parentElement).toBe(container);
      expect(icon.tagName).toBe('svg');
      expect(icon).toHaveAttribute('viewBox', '0 0 30 30');
      expect(icon.querySelectorAll('path').length).toBeGreaterThan(0);
      expect(icon).toHaveAttribute('color', '#0080c7');
      expect(icon).toHaveAttribute('stroke', 'currentColor');
      expect(icon).toHaveAttribute('pointer-events', 'none');
      expect(icon).toHaveAttribute('x', '0');
      expect(icon).toHaveAttribute('width', '103');
      expect(icon).toHaveAttribute('height', '103');

      // the pair is centred along the area: the icon ends where the label starts
      const iconBottom = Number(icon.getAttribute('y')) + 103;
      const labelCenter = Number(text.getAttribute('y'));

      expect(iconBottom).toBeLessThan(labelCenter);
      expect((Number(icon.getAttribute('y')) + 2 * labelCenter - iconBottom) / 2).toBeCloseTo(2000, 0);
    });

    test('moves with the area and is part of its undo step', () => {
      presprayArea.generatePresprayArea();
      presprayArea.startDrag();
      presprayArea.drag(100, 0);
      expect(document.getElementById('presprayAreaIcon')).toHaveAttribute('x', '100');
      presprayArea.endDrag();

      const [cmd] = mockAddCommandToHistory.mock.calls[0];

      expect(cmd.stack.map(({ elem }) => elem.tagName)).toEqual(['rect', 'text', 'svg']);
    });

    test('is centred along a new area height and hides with the area', () => {
      presprayArea.generatePresprayArea();
      mockGetHeight.mockReturnValue(2000);
      presprayArea.togglePresprayArea();

      const iconTop = Number(queryRequired(document, '#presprayAreaIcon').getAttribute('y'));
      const labelCenter = Number(queryRequired(document, '#presprayAreaRect text').getAttribute('y'));

      expect((iconTop + 2 * labelCenter - (iconTop + 103)) / 2).toBeCloseTo(1000, 0);
      setHasModuleLayer(null);
      presprayArea.togglePresprayArea();
      expect(document.getElementById('presprayAreaRect')).toHaveAttribute('display', 'none');
    });

    test('keeps its lines legible when zoomed out', () => {
      presprayArea.generatePresprayArea();

      const line = document.querySelector('#presprayAreaIcon [stroke-width]');

      // 1.4 in print.svg, drawn heavier beside the bold label
      expect(line).toHaveAttribute('stroke-width', '2.1');
      mockGetZoomRatio.mockReturnValue(0.1);
      eventEmitterFactory.createEventEmitter('canvas').emit('zoom-changed', 0.1, 1);
      // 1.5 screen px at 0.1 zoom and 103 / 30 canvas units per icon unit
      expect(line).toHaveAttribute('stroke-width', '4.37');
    });
  });
});
