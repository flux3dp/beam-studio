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
jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({
  makeImageSymbol: async () => null,
  makeSymbol: (wrapper: Element) => {
    const symbol = document.createElementNS('http://www.w3.org/2000/svg', 'symbol');
    const color = wrapper.firstElementChild?.getAttribute('data-color');

    symbol.id = 'piece';

    if (color) symbol.setAttribute('data-color', color);

    return symbol;
  },
}));
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/presets/preset-helper', () => ({ getAllPresets: jest.fn(), getDefaultPreset: jest.fn() }));
jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({ getDefaultModule: () => 15 }));

const mockCreateLayer = jest.fn((name: string, { parentCmd }: any) => {
  const { layerManager } = jest.requireActual('@core/app/svgedit/layer/layerManager');
  const layer = layerManager.createLayer(name, { parentCmd });

  // The real helper sets the requested paint even when the display name needs numbering.
  if (/^#[0-9A-F]{6}$/.test(name)) layer.setColor(name);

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
import { removeDefaultLayerIfEmpty } from '@core/helpers/layer/deleteLayer';
import type { TextPlacement } from '@core/helpers/svg-preprocessing/editableText';
import storage from '@core/implementations/storage';

import appendUseElement, { selectImportLayer } from './appendUseElement';
import { processOutputData } from './importSvg/utils/processOutputData';

const NS = 'http://www.w3.org/2000/svg';

/** Front holds "Cut"; Back, the active canvas, holds "Layer 1" */
const setUp = (): SVGSVGElement => {
  document.body.innerHTML = `
    <svg id="svgroot"><svg id="svg_defs"><defs/></svg><svg id="svgcontent">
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

const svgPart = (body: string, texts?: TextPlacement[]) =>
  Object.assign(new Blob(), { text: async () => `<svg xmlns="${NS}">${body}</svg>`, texts });

const colorOptions = { targetModule: LayerModule.LASER_UNIVERSAL, type: 'color' } as const;

describe('appendUseElement on a multi-canvas document', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDocumentStore.setState({ workarea: 'fbb1b' });
  });

  afterEach(() => jest.restoreAllMocks());

  test('ten separate color imports retain the renamed process, settings, order and independent undo', async () => {
    setUp();
    window.svgedit.transformlist ??= { removeElementFromListMap: jest.fn() };

    const front = layerManager.getCanvasLayers('c0')[0];

    front.setColor('#FF0000');

    const strokes = svgPart('<path stroke="rgb(100%, 0%, 0%)" fill="none" d="M1 2h3"/>');
    const colors = svgPart('<path fill="rgb(0%, 0%, 100%)" d="M1 2h3v1z"/>');
    const importFile = async () => {
      const parentCmd = new BatchCommand('Import');

      await processOutputData({ colors, strokes }, strokes, { ...colorOptions, parentCmd }, 'color');
      removeDefaultLayerIfEmpty({ parentCmd });

      return parentCmd;
    };

    await importFile();

    const red = layerManager.getLayerByDisplayName('#FF0000')!;
    const blue = layerManager.getLayerByDisplayName('#0000FF')!;

    layerManager.setCurrentLayer(red.getName());
    layerManager.setCurrentLayerName('Score');
    red.setColor('#f00');
    red.getGroup().setAttribute('data-speed', '45');

    for (let i = 1; i < 9; i++) await importFile();

    const last = await importFile();

    expect(layerManager.getCanvasDisplayNames()).toEqual(['Score', '#0000FF']);
    expect(mockCreateLayer).toHaveBeenCalledTimes(2);
    expect(front.getGroup().querySelector('use')).toBeNull();
    expect(red.getGroup().getAttribute('data-speed')).toBe('45');
    expect(red.getColor()).toBe('#f00');

    const counts = () => [red, blue].map((layer) => layer.getGroup().querySelectorAll('use').length);

    expect(counts()).toEqual([10, 10]);
    last.unapply();
    expect(counts()).toEqual([9, 9]);
    last.apply();
    expect(counts()).toEqual([10, 10]);
  });

  test('editable labels and their guide paths follow the reused color layer', async () => {
    setUp();

    const layer = layerManager.createLayer('Engrave')!;

    layer.setColor('rgb(255, 0, 0)');

    const red = 'rgb(100%, 0%, 0%)';
    const label: TextPlacement = {
      anchor: 'start',
      family: 'Arial',
      fill: red,
      fillOpacity: 1,
      guide: { d: 'M0 0H100', index: 6, offset: 0, percent: true },
      italic: false,
      lineSpacing: 1,
      matrix: [1, 0, 0, 1, 0, 0],
      opacity: 1,
      size: 12,
      spacing: 0,
      stroke: 'none',
      strokeOpacity: 1,
      strokeWidth: 0,
      value: 'Score',
      weight: 400,
      x: 0,
      y: 0,
    };
    const strokes = svgPart(`<path stroke="${red}" fill="none" data-guide-index="6" d="M0 0H100"/>`);
    const colors = svgPart('<path fill="rgb(0%, 0%, 100%)" d="M0 0h10v10z"/>', [label]);
    const parentCmd = new BatchCommand('Import');

    await processOutputData({ colors, strokes }, strokes, { ...colorOptions, parentCmd }, 'color');

    const guide = layer.getGroup().querySelector(':scope > path')!;

    expect(layer.getGroup().querySelector('textPath')?.textContent).toBe('Score');
    expect(layer.getGroup().querySelector('g > path[data-text-guide]')?.getAttribute('data-text-guide')).toBe(guide.id);
    expect(layerManager.getLayerByDisplayName('#FF0000')).toBeNull();
  });

  test.each([
    ['data-color', '#FE0000'],
    ['data-lock', 'true'],
    ['display', 'none'],
    ['data-ref', '1'],
    ['data-ref', 'true'],
    ['data-fullcolor', '1'],
    ['data-module', String(LayerModule.PRINTER)],
    ['data-module', String(LayerModule.LASER_1064)],
  ])('bypasses a stale color destination with %s=%s and keeps the numbered replacement', (key, value) => {
    setUp();

    const layerNames = new Map<string, string>();
    const select = () => selectImportLayer(new BatchCommand('Import'), '#f00', { ...colorOptions, layerNames });

    select();

    const original = layerManager.getCurrentLayer()!;

    original.getGroup().setAttribute(key, value);
    select();

    const replacement = layerManager.getCurrentLayer()!;

    expect(replacement.getDisplayName()).toBe('#FF0000 1');
    expect(replacement.getColor()).toBe('#FF0000');
    expect(original.getGroup().getAttribute(key)).toBe(value);
    layerNames.clear();
    select();
    expect(layerManager.getCurrentLayer()).toBe(replacement);
    expect(mockCreateLayer).toHaveBeenCalledTimes(2);
  });

  test('prefers a valid cached destination, then the hex name, current layer and topmost match', () => {
    setUp();

    const first = layerManager.createLayer('Score')!;
    const top = layerManager.createLayer('Cut')!;

    first.setColor('#f00');
    top.setColor('#ff0000');

    const select = (layerNames = new Map<string, string>()) => {
      selectImportLayer(new BatchCommand('Import'), 'rgb(255, 0, 0)', { ...colorOptions, layerNames });

      return layerManager.getCurrentLayer();
    };

    layerManager.setCurrentLayer(layerManager.getLayerByDisplayName('Layer 1')!.getName());
    expect(select()).toBe(top);
    layerManager.setCurrentLayer(first.getName());

    const assigned = new Map<string, string>();

    expect(select(assigned)).toBe(first);

    const named = layerManager.createLayer('#FF0000')!;

    expect(select(assigned)).toBe(first);
    expect(select()).toBe(named);
    expect(mockCreateLayer).not.toHaveBeenCalled();
  });

  test('gives the first grey import its hex name and palette settings on a fresh canvas', () => {
    setUp();
    layerManager.getCurrentLayer()!.setColor('#333333');

    const get = storage.get.bind(storage);
    const array = [{ color: '#333', power: 15, repeat: 3, speed: 20 }];

    jest
      .spyOn(storage, 'get')
      .mockImplementation((key) => (key === 'layer-color-config' ? { array, dict: {} } : get(key)));
    selectImportLayer(new BatchCommand('Import'), 'rgb(20%, 20%, 20%)', colorOptions);

    const grey = layerManager.getCurrentLayer()!;

    expect(grey.getDisplayName()).toBe('#333333');
    expect(grey.getGroup().getAttribute('data-repeat')).toBe('3');
  });

  test('keeps a configured grey layer even when it still has the default name and no artwork', () => {
    setUp();

    const grey = layerManager.getCurrentLayer()!;

    grey.setColor('#333');
    grey.getGroup().setAttribute('data-speed', '42');
    selectImportLayer(new BatchCommand('Import'), 'rgb(20%, 20%, 20%)', colorOptions);
    expect(layerManager.getCurrentLayer()).toBe(grey);
    expect(grey.getGroup().getAttribute('data-speed')).toBe('42');
    expect(mockCreateLayer).not.toHaveBeenCalled();
  });

  test('does not infer a renamed black process from a gradient', () => {
    setUp();

    const black = layerManager.createLayer('Black cut')!;

    black.setColor('#000000');
    selectImportLayer(new BatchCommand('Import'), 'url(#gradient)', colorOptions);
    expect(layerManager.getCurrentLayer()).not.toBe(black);
    expect(layerManager.getCurrentLayer()?.getDisplayName()).toBe('#000000');
  });

  test('a new color layer uses the requested laser module on every subsequent import', () => {
    setUp();

    const options = { ...colorOptions, targetModule: LayerModule.LASER_20W_DIODE };

    selectImportLayer(new BatchCommand('Import'), 'rgb(100%, 0%, 0%)', options);

    const red = layerManager.getCurrentLayer()!;

    expect(red.getGroup().getAttribute('data-module')).toBe(String(options.targetModule));
    selectImportLayer(new BatchCommand('Import'), '#F00', options);
    expect(layerManager.getCurrentLayer()).toBe(red);
    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
  });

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

  test.each([
    ['data-lock', 'true'],
    ['display', 'none'],
    ['data-ref', '1'],
  ])('keeps a source layer separate from its protected namesake with %s=%s', (key, value) => {
    setUp();

    const original = layerManager.getCurrentLayer()!;
    const options = { layerName: 'Layer 1', layerNames: new Map<string, string>(), type: 'layer' } as const;

    original.getGroup().setAttribute(key, value);
    appendUseElement(makeSymbol(), options);
    appendUseElement(makeSymbol(), options);
    expect(original.getGroup().querySelector('use')).toBeNull();
    expect(layerManager.getCurrentLayer()!.getGroup().querySelectorAll('use')).toHaveLength(2);
    expect(mockCreateLayer).toHaveBeenCalledTimes(1);
  });

  test('separates loose artwork from a named source matching the active layer, including redo', async () => {
    setUp();
    window.svgedit.transformlist ??= { removeElementFromListMap: jest.fn() };

    const first = layerManager.getCurrentLayer()!;
    const parentCmd = new BatchCommand('Import');
    const part = svgPart('<path d="M1 2h3"/>');

    await processOutputData(
      // The divider emits loose artwork first, followed by its named layers.
      Object.fromEntries([
        ['nolayer', part],
        ['Layer 1', part],
      ]),
      part,
      { parentCmd, targetModule: LayerModule.LASER_UNIVERSAL, type: 'layer' },
      'layer',
    );

    const second = layerManager.getCurrentLayer()!;
    const counts = () => [first, second].map((layer) => layer.getGroup().querySelectorAll('use').length);

    expect(first).not.toBe(second);
    expect(counts()).toEqual([1, 1]);
    parentCmd.unapply();
    expect(first.getGroup().querySelector('use')).toBeNull();
    parentCmd.apply();
    expect(counts()).toEqual([1, 1]);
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
    ['Plate#12#P35S30', '35', '30'],
    ['Plate#section#s24p0', '0', '24'],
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
