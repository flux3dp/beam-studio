jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/actions/beambox/font-funcs', () => ({ requestFontsOfTheFontFamily: () => [] }));
jest.mock('@core/helpers/layer/check-vector', () => () => false);
jest.mock('@core/helpers/svg-editor-helper', () => {
  let id = 0;

  return {
    getSVGAsync: (callback: (global: unknown) => void) =>
      callback({
        Canvas: {
          call: jest.fn(),
          cleanupElement: jest.fn(),
          getHref: (element: SVGUseElement) => element.getAttribute('xlink:href'),
          getNextId: () => {
            id += 1;

            return `svg_${id}`;
          },
          handleGenerateSensorArea: jest.fn(),
          prepareDividedSvg: jest.fn(),
          prepareSvg: jest.fn(),
        },
      }),
    getSVGEdit: () => ({
      utilities: { text2xml: (text: string) => new DOMParser().parseFromString(text, 'image/svg+xml') },
    }),
  };
});
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/stl/sync', () => ({ collectStlObjects: () => [] }));
jest.mock('@core/app/svgedit/utils/getBBox', () => ({ getBBox: () => ({ height: 10, width: 20, x: 0, y: 0 }) }));
jest.mock('@core/app/svgedit/operations/parseSvg', () => () => ({
  symbols: [Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'symbol'), { id: 'piece' })],
}));
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ makeImageSymbol: async () => null }));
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
  getObjectLayer: (element: SVGUseElement) => ({ elem: element.closest('g.layer') }),
}));

import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { BatchCommand } from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import storage from '@core/implementations/storage';

import appendUseElement, { selectImportLayer } from './appendUseElement';
import { processOutputData } from './importSvg/utils/processOutputData';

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

  it.each([
    ['#ff0000', undefined],
    ['#ff0000', { '#FF0000': 0 }],
    ['#ff0000', { '#FF0000': 9 }],
    ['#f00', undefined],
    ['rgb(255, 0, 0)', undefined],
  ] as const)('uses the matching saved color %s when the legacy index is %j', (color, dict) => {
    setUp();

    const array = [
      { color: '#0000FF', power: 7, repeat: 1, speed: 33 },
      ...(color === '#ff0000' ? [{ color: '#F00', power: 80, repeat: 7, speed: 12 }] : []),
      { color, power: 0, repeat: 2, speed: 42 },
    ];
    const get = storage.get.bind(storage);

    jest.spyOn(storage, 'get').mockImplementation((key) => (key === 'layer-color-config' ? { array, dict } : get(key)));
    selectImportLayer(new BatchCommand('Import'), 'rgb(100%, 0%, 0%)', {
      targetModule: LayerModule.LASER_10W_DIODE,
      type: 'color',
    });

    const layer = layerManager.getLayerByDisplayName('#FF0000')!.getGroup();

    expect(layer.getAttribute('data-strength')).toBe('0');
    expect(layer.getAttribute('data-speed')).toBe('42');
    expect(layer.getAttribute('data-repeat')).toBe('2');
  });

  test('a later part named Layer 1 reuses the empty configured layer on Back', async () => {
    setUp();
    window.svgedit.transformlist ??= { removeElementFromListMap: jest.fn() };

    const firstLayer = layerManager.getLayerByDisplayName('Layer 1')!.getGroup();
    const parentCmd = new BatchCommand('Import');
    const part = Object.assign(new Blob(), {
      text: async () => '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 2h3"/></svg>',
    });

    firstLayer.setAttribute('data-speed', '42');
    await processOutputData(
      { Cut: part, 'Layer 1': part },
      part,
      { parentCmd, targetModule: LayerModule.LASER_10W_DIODE, type: 'layer' },
      'layer',
    );
    expect(firstLayer.isConnected).toBe(true);
    expect(firstLayer.getAttribute('data-speed')).toBe('42');
    expect(firstLayer.querySelectorAll('use')).toHaveLength(1);
    expect(layerManager.getCanvasLayers('c0')[0].getGroup().querySelector('use')).toBeNull();
    parentCmd.unapply();
    expect(firstLayer.querySelector('use')).toBeNull();
    parentCmd.apply();
    expect(firstLayer.querySelectorAll('use')).toHaveLength(1);
  });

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
