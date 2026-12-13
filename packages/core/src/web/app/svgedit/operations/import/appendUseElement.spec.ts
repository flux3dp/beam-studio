jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/helpers/svg-editor-helper', () => {
  let id = 0;

  return {
    getSVGAsync: (callback: (global: unknown) => void) =>
      callback({
        Canvas: {
          getNextId: () => {
            id += 1;

            return `svg_${id}`;
          },
        },
      }),
  };
});
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/presets/preset-helper', () => ({ getAllPresets: jest.fn(), getDefaultPreset: jest.fn() }));
jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getDefaultModule: () => 15 }));

const mockCreateLayer = jest.fn((name: string, { parentCmd }: any) => {
  const { layerManager } = jest.requireActual('@core/app/svgedit/layer/layerManager');
  const layer = layerManager.createLayer(name, { parentCmd });

  return { layer: layer.getGroup(), name: layer.getName() };
});

jest.mock('@core/helpers/layer/layer-helper', () => ({
  createLayer: (...args: [string, any]) => mockCreateLayer(...args),
}));

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import layerManager from '@core/app/svgedit/layer/layerManager';

import appendUseElement from './appendUseElement';

const NS = 'http://www.w3.org/2000/svg';

/** Front holds "Cut"; Back, the active canvas, holds "Layer 1" */
const setUp = (): SVGSVGElement => {
  document.body.innerHTML = `
    <svg id="svgroot"><svg id="svgcontent">
      <g class="layer"><title>Cut</title></g>
      <g class="layer" data-canvas-id="c-back"><title>Layer 1</title></g>
      <metadata class="beam-canvases">{"version":1,"canvases":[{"id":"c0","name":"Front"},{"id":"c-back","name":"Back"}]}</metadata>
    </svg></svg>`;

  const svgContent = document.getElementById('svgcontent') as unknown as SVGSVGElement;

  layerManager.reset(svgContent, true);
  layerManager.setActiveCanvas('c-back');

  return svgContent;
};

const makeSymbol = (): SVGSymbolElement => {
  const symbol = document.createElementNS(NS, 'symbol') as SVGSymbolElement;

  symbol.id = `symbol_${Math.random()}`;

  return symbol;
};

describe('appendUseElement on a multi-canvas document', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ workarea: 'fbb1b' });
  });

  afterEach(() => jest.restoreAllMocks());

  test.each([
    ['Draw#P15S30', '15', '30'],
    ['Draw#P0S20', '0', '20'],
    ['Draw#s21.23p18.56', '18.6', '21.2'],
    ['Draw#P-4S0', '0', '0.5'],
    ['Draw#P130S301', '100', '300'],
    ['Draw#S40', null, '40'],
    ['Draw#P25', '25', null],
  ])('sets the source parameters for %s on the new layer', (layerName, power, speed) => {
    setUp();
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const { element } = appendUseElement(makeSymbol(), { layerName, type: 'layer' })!;
    const layer = element.closest('g.layer')!;

    expect(layer.getAttribute('data-strength')).toBe(power);
    expect(layer.getAttribute('data-speed')).toBe(speed);
  });

  test('additional parts and later imports preserve the current settings of a named layer', () => {
    setUp();
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    const options = { layerName: 'Draw#P15S30', layerNames: new Map<string, string>(), type: 'layer' } as const;
    const first = appendUseElement(makeSymbol(), options)!;
    const layer = first.element.closest('g.layer')!;

    layer.setAttribute('data-strength', '0');
    layer.setAttribute('data-speed', '45');

    const second = appendUseElement(makeSymbol(), options)!;
    const third = appendUseElement(makeSymbol(), { ...options, layerNames: new Map() })!;

    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
    expect(second.element.closest('g.layer')).toBe(layer);
    expect(third.element.closest('g.layer')).toBe(layer);
    expect(layer.getAttribute('data-strength')).toBe('0');
    expect(layer.getAttribute('data-speed')).toBe('45');
  });

  test('a layer name another canvas uses gets its own layer here, and every part of the import goes into it', () => {
    setUp();

    const layerNames = new Map<string, string>();
    const first = appendUseElement(makeSymbol(), { layerName: 'Cut', layerNames, type: 'layer' })!;
    const second = appendUseElement(makeSymbol(), { layerName: 'Cut', layerNames, type: 'layer' })!;

    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
    expect(useCanvasesStore.getState().activeCanvasId).toBe('c-back');
    // the same name as Front's layer: names are unique per canvas
    expect(layerManager.getCanvasDisplayNames('c-back')).toEqual(['Layer 1', 'Cut']);
    expect(first.element.closest('g.layer')?.querySelector('title')?.textContent).toBe('Cut@@c-back');
    expect(second.element.closest('g.layer')).toBe(first.element.closest('g.layer'));
    // Front's layer is untouched
    expect(layerManager.getCanvasLayers('c0')[0].getGroup().querySelector('use')).toBeNull();
  });

  test('a layer showing the requested name on this canvas takes the parts of a later import', () => {
    setUp();
    appendUseElement(makeSymbol(), { layerName: 'Cut', layerNames: new Map(), type: 'layer' });
    mockCreateLayer.mockClear();

    const { element } = appendUseElement(makeSymbol(), { layerName: 'Cut', layerNames: new Map(), type: 'layer' })!;

    expect(mockCreateLayer).not.toHaveBeenCalled();
    expect(element.closest('g.layer')?.querySelector('title')?.textContent).toBe('Cut@@c-back');
    expect(layerManager.getCurrentLayerName()).toBe('Cut@@c-back');
  });

  test('without a layer name, artwork goes into the current layer of the active canvas', () => {
    setUp();

    const { element } = appendUseElement(makeSymbol(), { type: 'nolayer' })!;

    expect(element.closest('g.layer')?.getAttribute('data-canvas-id')).toBe('c-back');
    expect(mockCreateLayer).not.toHaveBeenCalled();
  });
});
