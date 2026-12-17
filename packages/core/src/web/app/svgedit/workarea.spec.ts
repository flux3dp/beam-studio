import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { workareaConstants } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';

import type { WorkareaDocumentState } from './workarea';
import workareaManager, { getWorkareaBoundary, getWorkareaLayout, isTopExpansionShown } from './workarea';

type Case = {
  expected: { expansion: number[]; height: number; maxX: number; maxY: number; minY: number; modelHeight: number };
  model: Parameters<typeof workareaManager.setWorkarea>[0];
  name: string;
  state: Record<string, unknown>;
};

const baseState: WorkareaDocumentState = {
  'auto-feeder': false,
  'auto-feeder-height': undefined,
  borderless: false,
  'customized-dimension': {},
  'enable-4c': false,
  'extend-rotary-workarea': false,
  'pass-through': false,
  'pass-through-height': undefined,
  rotary_mode: false,
};

// values recorded from setWorkarea before the boundary computation was extracted
const cases: Case[] = [
  {
    expected: { expansion: [0, 0], height: 2100, maxX: 3000, maxY: 2100, minY: -0, modelHeight: 2100 },
    model: 'fbm1',
    name: 'plain model',
    state: {},
  },
  {
    expected: { expansion: [0, 0], height: 3200, maxX: 4300, maxY: 3200, minY: -0, modelHeight: 3200 },
    model: 'ado1',
    name: 'model with a display height',
    state: {},
  },
  {
    expected: { expansion: [0, 0], height: 1100, maxX: 1100, maxY: 1100, minY: -0, modelHeight: 1100 },
    model: 'fpm1',
    name: 'Promark custom size',
    state: { 'customized-dimension': { fpm1: { height: 110, width: 110 } } },
  },
  {
    expected: { expansion: [0, 3900], height: 5000, maxX: 1100, maxY: 5000, minY: -0, modelHeight: 1100 },
    model: 'fpm1',
    name: 'Promark custom size, rotary extended',
    state: {
      'customized-dimension': { fpm1: { height: 110, width: 110 } },
      'extend-rotary-workarea': true,
      rotary_mode: true,
    },
  },
  {
    expected: { expansion: [0, 2900], height: 5000, maxX: 3000, maxY: 5000, minY: -0, modelHeight: 2100 },
    model: 'fbm1',
    name: 'rotary extended without a boundary',
    state: { 'extend-rotary-workarea': true, rotary_mode: true },
  },
  {
    expected: { expansion: [0, 1800], height: 5000, maxX: 4300, maxY: 5000, minY: -0, modelHeight: 3200 },
    model: 'ado1',
    name: 'rotary extended with a boundary',
    state: { 'extend-rotary-workarea': true, rotary_mode: true },
  },
  {
    expected: { expansion: [0, 0], height: 3200, maxX: 4300, maxY: 3200, minY: -0, modelHeight: 3200 },
    model: 'ado1',
    name: 'rotary not extended',
    state: { rotary_mode: true },
  },
  {
    expected: { expansion: [0, 2900], height: 5000, maxX: 3000, maxY: 5000, minY: -0, modelHeight: 2100 },
    model: 'fbm1',
    name: 'pass-through height (open bottom)',
    state: { borderless: true, 'pass-through': true, 'pass-through-height': 500 },
  },
  {
    expected: { expansion: [0, 0], height: 2100, maxX: 3000, maxY: 2100, minY: -0, modelHeight: 2100 },
    model: 'fbm1',
    name: 'pass-through without open bottom',
    state: { borderless: false, 'pass-through': true, 'pass-through-height': 500 },
  },
  {
    expected: { expansion: [0, 6750], height: 10500, maxX: 6000, maxY: 10500, minY: -0, modelHeight: 3750 },
    model: 'fbb2',
    name: 'auto feeder height',
    state: { 'auto-feeder': true, 'auto-feeder-height': 1050 },
  },
  {
    expected: { expansion: [400, 0], height: 2800, maxX: 3600, maxY: 2400, minY: -400, modelHeight: 2400 },
    model: 'fbm2',
    name: 'printing band with printing on',
    state: { 'enable-4c': true },
  },
  {
    expected: { expansion: [0, 0], height: 2400, maxX: 3600, maxY: 2400, minY: -0, modelHeight: 2400 },
    model: 'fbm2',
    name: 'no printing band with printing off',
    state: { 'enable-4c': false },
  },
  {
    expected: { expansion: [0, 0], height: 2400, maxX: 3600, maxY: 2400, minY: -0, modelHeight: 2400 },
    model: 'fbm2',
    name: 'no printing band in rotary mode',
    state: { 'enable-4c': true, rotary_mode: true },
  },
  {
    expected: { expansion: [0, 0], height: 2150, maxX: 3000, maxY: 2150, minY: -0, modelHeight: 2150 },
    model: 'fuv1',
    name: 'printing on a model without a printing band',
    state: { 'enable-4c': true },
  },
];

describe('workareaManager.setWorkarea', () => {
  it.each(cases)('$name', ({ expected, model, state }) => {
    useDocumentStore.setState({ ...baseState, ...state } as any);
    workareaManager.setWorkarea(model);

    expect({
      expansion: workareaManager.expansion,
      height: workareaManager.height,
      maxX: workareaManager.boundary.maxX,
      maxY: workareaManager.boundary.maxY,
      minY: workareaManager.boundary.minY,
      modelHeight: workareaManager.modelHeight,
    }).toEqual(expected);
    expect(workareaManager.boundary.minX).toBe(0);
    expect(workareaManager.minY).toBe(expected.minY);
    expect(workareaManager.maxY).toBe(expected.maxY);
    expect(workareaManager.width).toBe(expected.maxX);
  });

  // the backends' fbm2 module boundaries assume a 280 mm task with the laser origin 40 mm down
  it.each([
    { name: 'printing on', state: { 'enable-4c': true } },
    { name: 'printing off', state: { 'enable-4c': false } },
  ])('keeps the beamo II task frame with $name', ({ state }) => {
    useDocumentStore.setState({ ...baseState, ...state } as any);
    workareaManager.setWorkarea('fbm2');

    expect(workareaManager.taskMinY).toBe(-400);
    expect(workareaManager.taskHeight).toBe(2800);
  });

  it('has no hidden task strip in rotary mode', () => {
    useDocumentStore.setState({ ...baseState, 'enable-4c': false, rotary_mode: true } as any);
    workareaManager.setWorkarea('fbm2');

    expect(workareaManager.taskMinY).toBe(workareaManager.minY);
    expect(workareaManager.taskHeight).toBe(workareaManager.height);
  });
});

describe('getWorkareaLayout', () => {
  it.each(cases)('matches setWorkarea: $name', ({ expected, model, state }) => {
    const layout = getWorkareaLayout(model, { ...baseState, ...state } as any);

    expect(layout.expansion).toEqual(expected.expansion);
    expect(layout.height).toBe(expected.height);
    expect(layout.modelHeight).toBe(expected.modelHeight);
    expect(layout.width).toBe(expected.maxX);
    expect(layout.boundary).toEqual({ maxX: expected.maxX, maxY: expected.maxY, minX: 0, minY: expected.minY });
  });

  it('uses the given values instead of the document store', () => {
    useDocumentStore.setState({
      ...baseState,
      'customized-dimension': { fpm1: { height: 110, width: 110 } },
      'extend-rotary-workarea': false,
      rotary_mode: false,
    } as any);

    expect(
      getWorkareaBoundary('fpm1', {
        ...baseState,
        'customized-dimension': { fpm1: { height: 200, width: 200 } },
        'extend-rotary-workarea': true,
        rotary_mode: true,
      } as any),
    ).toEqual({ maxX: 2000, maxY: 5000, minX: 0, minY: -0 });
    expect(getWorkareaBoundary('fbm1', { ...baseState, 'auto-feeder': true, borderless: true } as any)).toEqual({
      maxX: 3000,
      maxY: 2100,
      minX: 0,
      minY: -0,
    });
    expect(useDocumentStore.getState()['customized-dimension']).toEqual({ fpm1: { height: 110, width: 110 } });
  });
});

describe('isTopExpansionShown', () => {
  const { supportedModules } = workareaConstants.fbm2;

  afterEach(() => {
    workareaConstants.fbm2.supportedModules = supportedModules;
  });

  it("shows beamo II's printing band only with printing on and outside rotary mode", () => {
    expect(isTopExpansionShown('fbm2', { 'enable-4c': true, rotary_mode: false })).toBe(true);
    expect(isTopExpansionShown('fbm2', { 'enable-4c': false, rotary_mode: false })).toBe(false);
    expect(isTopExpansionShown('fbm2', { 'enable-4c': true, rotary_mode: true })).toBe(false);
    expect(isTopExpansionShown('fuv1', { 'enable-4c': true, rotary_mode: false })).toBe(false);
    expect(isTopExpansionShown('fbm1', { 'enable-4c': true, rotary_mode: false })).toBe(false);
  });

  it('hides it where the printing module is not offered, even with a leftover printing switch', () => {
    workareaConstants.fbm2.supportedModules = supportedModules!.filter((module) => module !== LayerModule.PRINTER_4C);

    expect(isTopExpansionShown('fbm2', { 'enable-4c': true, rotary_mode: false })).toBe(false);
    expect(getWorkareaLayout('fbm2', { ...baseState, 'enable-4c': true })).toMatchObject({
      boundary: { maxY: 2400, minY: -0 },
      expansion: [0, 0],
      height: 2400,
    });
  });
});

describe('Fit within the visible canvas', () => {
  test.each([
    { controlsHeight: 40, dpiLift: 0, previewHeight: 0, ruler: 16 },
    { controlsHeight: 96, dpiLift: 24, previewHeight: 62, ruler: 0 },
  ])(
    'reserves the actual rulers and bottom obstacles, with no second margin ($controlsHeight px controls)',
    ({ controlsHeight, dpiLift, previewHeight, ruler }) => {
      const fixture = document.createElement('div');

      fixture.innerHTML = `<div id="workarea-container"><div id="ruler_x"></div><div id="ruler_y"></div>
      <div id="workarea"><div id="svgcanvas"><svg id="svgroot"><svg id="canvasBackground"/></svg></div></div>
      <div data-canvas-obstacle id="controls"></div><div data-canvas-obstacle id="dpi"></div>
      <div data-canvas-obstacle hidden></div></div>`;
      document.body.appendChild(fixture);

      const container = fixture.querySelector<HTMLElement>('#workarea-container')!;
      const area = fixture.querySelector<HTMLElement>('#workarea')!;
      const width = 375;
      const height = 600;
      const controlsTop = height - previewHeight - 20 - controlsHeight;
      const safeBottom = controlsTop - dpiLift;

      for (const element of [area, container]) {
        Object.defineProperties(element, { clientHeight: { value: height }, clientWidth: { value: width } });
      }

      const measure = (selector: string, w: number, h: number, top: number) => {
        jest.spyOn(fixture.querySelector(selector)!, 'getBoundingClientRect').mockReturnValue({
          height: h,
          left: 50,
          top,
          width: w,
        } as DOMRect);
      };

      measure('#workarea-container', width, height, 40);
      measure('#ruler_x', width, ruler, 40);
      measure('#ruler_y', ruler, height, 40);
      measure('#controls', 144, controlsHeight, 40 + controlsTop);
      measure('#dpi', 100, 20, 40 + (dpiLift ? safeBottom : controlsTop + 10));

      const { height: documentHeight, minY, width: documentWidth } = workareaManager;
      const originalZoom = workareaManager.zoomRatio;

      try {
        workareaManager.resetView();

        const zoom = 0.95 * Math.min((width - ruler) / documentWidth, (safeBottom - ruler) / documentHeight);
        const background = fixture.querySelector('#canvasBackground')!;

        expect(workareaManager.zoomRatio).toBeCloseTo(zoom);
        expect(
          Number(fixture.querySelector<HTMLElement>('#svgcanvas')!.style.getPropertyValue('--beam-dash-zoom')),
        ).toBeCloseTo(zoom);
        expect(Number(background.getAttribute('x')) - area.scrollLeft + (documentWidth * zoom) / 2).toBeCloseTo(
          (width + ruler) / 2,
        );
        expect(Number(background.getAttribute('y')) - area.scrollTop + (minY + documentHeight / 2) * zoom).toBeCloseTo(
          (safeBottom + ruler) / 2,
        );
      } finally {
        workareaManager.zoomRatio = originalZoom;
        fixture.remove();
      }
    },
  );
});

describe('workareaManager.init', () => {
  it("lays the canvas out again when printing switches beamo II's printing band, and only then", () => {
    const resetView = jest.spyOn(workareaManager, 'resetView').mockImplementation(() => {});
    const content = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const shape = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    content.id = 'svgcontent';
    shape.setAttribute('y', '-300');
    content.appendChild(shape);
    document.body.appendChild(content);

    try {
      useDocumentStore.setState({ ...baseState, 'enable-4c': true, workarea: 'fbm2' });
      workareaManager.init('fbm2');
      expect(workareaManager.minY).toBe(-400);

      // the store is a plain mock in specs: drive the subscription by hand
      const [selector, listener, { equalityFn }] = (useDocumentStore.subscribe as unknown as jest.Mock).mock.calls.at(
        -1,
      );
      const select = (state: Record<string, unknown>) => selector({ ...baseState, workarea: 'fbm2', ...state });
      const changes = (from: Record<string, unknown>, to: Record<string, unknown>) =>
        !equalityFn(select(from), select(to));

      expect(changes({ 'enable-4c': true }, { 'enable-4c': false })).toBe(true);
      // a model without a band keeps its canvas, and its view, when printing is switched
      expect(changes({ 'enable-4c': true, workarea: 'fuv1' }, { 'enable-4c': false, workarea: 'fuv1' })).toBe(false);
      expect(changes({ 'enable-4c': true, workarea: 'fbm1' }, { 'enable-4c': false, workarea: 'fbm1' })).toBe(false);

      // printing off: the band goes, artwork in it keeps its machine position
      useDocumentStore.setState({ 'enable-4c': false });
      listener(select({ 'enable-4c': false }));
      expect(workareaManager.minY).toBe(-0);
      expect(workareaManager.height).toBe(2400);
      expect(content.getAttribute('viewBox')).toBe('0 0 3600 2400');
      expect(shape.getAttribute('y')).toBe('-300');
      expect(resetView).toHaveBeenCalledTimes(1);

      // and comes back with printing (undo of a file load or a Document Settings change alike)
      useDocumentStore.setState({ 'enable-4c': true });
      listener(select({ 'enable-4c': true }));
      expect(workareaManager.minY).toBe(-400);
      expect(workareaManager.height).toBe(2800);
      expect(content.getAttribute('viewBox')).toBe('0 0 3600 2800');
      expect(shape.getAttribute('y')).toBe('-300');
      expect(resetView).toHaveBeenCalledTimes(2);
    } finally {
      resetView.mockRestore();
      content.remove();
    }
  });
});
