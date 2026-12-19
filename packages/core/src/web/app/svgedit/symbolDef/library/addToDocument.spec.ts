jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: (...args: any[]) => mockPopUp(...args) }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: jest.fn(),
  getLayerByName: jest.fn(),
  getLayerElementByName: jest.fn(),
}));

jest.mock('@core/helpers/layer/layer-helper', () => ({ showUnavailableLayer: jest.fn() }));
jest.mock('@core/app/svgedit/workarea', () => ({}));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());

const mockGetNextId = jest.fn();
const mockFindDefs = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: any) => cb({ Canvas: { getNextId: () => mockGetNextId() } }),
}));
jest.mock('@core/app/svgedit/utils/findDef', () => () => mockFindDefs());
jest.mock('@core/app/svgedit/history/history', () => ({
  InsertElementCommand: class {
    constructor(public elem: Element) {}
  },
}));
jest.mock('../convertToSymbol', () => ({ getUniqueSymbolName: jest.fn() }));
jest.mock('../redefine', () => ({ redefineSymbol: jest.fn() }));

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';

import layerManager from '@core/app/svgedit/layer/layerManager';
import { showUnavailableLayer } from '@core/helpers/layer/layer-helper';

import {
  addExtraDefs,
  addSymbolFileToDocument,
  askLayerConflict,
  askNameConflict,
  copyLayerParams,
} from './addToDocument';
import type { ParsedSymbolFile } from './symbolFile';

describe('symbol insert prompts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useGlobalPreferenceStore.setState({ 'symbol-layer-conflict': 'ask', 'symbol-name-conflict': 'ask' });
  });

  test('ask when the preference is ask', async () => {
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[1]());
    await expect(askNameConflict('Badge')).resolves.toBe('keep');
    mockPopUp.mockImplementationOnce(({ callbacks }) => callbacks[1]());
    await expect(askLayerConflict('Cut')).resolves.toBe('symbol');
    expect(mockPopUp).toHaveBeenCalledTimes(2);
  });

  test.each(['display="none"', 'data-lock="true"'])(
    'refuses placement before creating layers when a reused layer has %s',
    async (attrs) => {
      const [def, layer] = parseDefs(
        '<symbol><g data-symbol-layer="New"><rect /></g><g data-symbol-layer="Cut"><rect /></g></symbol><g ' +
          attrs +
          ' />',
      );

      mockFindDefs.mockReturnValue(document.createElementNS('http://www.w3.org/2000/svg', 'defs'));
      useGlobalPreferenceStore.setState({ 'symbol-layer-conflict': 'canvas' });
      (layerManager.getLayerByName as jest.Mock).mockReturnValueOnce(null).mockReturnValueOnce({});
      (layerManager.getLayerElementByName as jest.Mock).mockReturnValue(layer);

      await expect(addSymbolFileToDocument({ def } as ParsedSymbolFile, { forPlacement: true })).resolves.toBeNull();
      expect(showUnavailableLayer).toHaveBeenCalledTimes(1);
      expect(layerManager.createLayer).not.toHaveBeenCalled();
      expect(mockGetNextId).not.toHaveBeenCalled();
    },
  );

  test('take a fixed preference without asking', async () => {
    useGlobalPreferenceStore.setState({ 'symbol-layer-conflict': 'canvas', 'symbol-name-conflict': 'replace' });

    await expect(askNameConflict('Badge')).resolves.toBe('replace');
    await expect(askLayerConflict('Cut')).resolves.toBe('canvas');
    expect(mockPopUp).not.toHaveBeenCalled();
  });
});

const parseDefs = (markup: string): Element[] =>
  Array.from(
    new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><defs>${markup}</defs></svg>`,
      'image/svg+xml',
    ).documentElement.firstElementChild!.children,
  );

describe('addExtraDefs', () => {
  let defs: Element;
  let subCommands: Array<{ elem: Element }>;
  const batchCmd = { addSubCommand: (cmd: any) => subCommands.push(cmd) } as any;

  beforeEach(() => {
    // the new ids run through the old ones, as they do in a document
    let count = 5;

    jest.clearAllMocks();
    subCommands = [];
    defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    mockFindDefs.mockReturnValue(defs);
    mockGetNextId.mockImplementation(() => `svg_${(count += 1)}`);
  });

  test('renews every id, nested ones included, and every reference to them', () => {
    const extraDefs = parseDefs(
      `<symbol id="svg_5" data-image-symbol="svg_5_image">
        <style>#svg_5 .st0 { fill: red } #svg_5 .st1 { clip-path: url(#svg_6) }</style>
        <clipPath id="svg_6"><rect id="svg_7" width="5" height="5" /></clipPath>
        <linearGradient id="svg_8" /><linearGradient id="svg_9" xlink:href="#svg_8" />
        <path id="svg_10" clip-path="url(#svg_6)" fill="url(#svg_9)" />
      </symbol>
      <symbol id="svg_5_image" data-origin-symbol="svg_5"><image /></symbol>`,
    );
    const idMap = addExtraDefs({ extraDefs } as ParsedSymbolFile, batchCmd);
    const [symbol, imageSymbol] = Array.from(defs.children);
    const newId = (oldId: string) => idMap.get(oldId)!;

    // no id of the file is left, so none can clash with the document
    expect(Array.from(defs.querySelectorAll('[id]')).map((elem) => elem.id)).toEqual(
      ['svg_5', 'svg_6', 'svg_7', 'svg_8', 'svg_9', 'svg_10', 'svg_5_image'].map(newId),
    );
    expect(new Set(idMap.values()).size).toBe(7);
    // the image version keeps the id the app knows it by
    expect(imageSymbol.id).toBe(`${symbol.id}_image`);
    expect(imageSymbol.getAttribute('data-origin-symbol')).toBe(symbol.id);
    expect(symbol.getAttribute('data-image-symbol')).toBe(imageSymbol.id);
    // references inside follow
    expect(symbol.querySelector('path')!.getAttribute('clip-path')).toBe(`url(#${newId('svg_6')})`);
    expect(symbol.querySelector('path')!.getAttribute('fill')).toBe(`url(#${newId('svg_9')})`);
    expect(symbol.querySelectorAll('linearGradient')[1].getAttribute('xlink:href')).toBe(`#${newId('svg_8')}`);
    // the CSS of an imported SVG is scoped by the symbol id and points at the defs inside it
    expect(symbol.querySelector('style')!.textContent).toBe(
      `#${symbol.id} .st0 { fill: red } #${symbol.id} .st1 { clip-path: url(#${newId('svg_6')}) }`,
    );
    expect(subCommands.map(({ elem }) => elem)).toEqual([symbol, imageSymbol]);
  });
});

describe('symbol insert prompts with hostile names', () => {
  test('names from a symbol file are shown as text', async () => {
    useGlobalPreferenceStore.setState({ 'symbol-layer-conflict': 'ask', 'symbol-name-conflict': 'ask' });
    mockPopUp.mockImplementation(({ callbacks }) => callbacks[2]());

    await askNameConflict('<img src=x onerror=alert(1)>');
    await askLayerConflict('<b>Cut</b>');

    expect(mockPopUp.mock.calls[0][0].message).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(mockPopUp.mock.calls[0][0].message).not.toContain('<img');
    expect(mockPopUp.mock.calls[1][0].message).toContain('&lt;b&gt;Cut&lt;/b&gt;');
  });
});

describe('copyLayerParams', () => {
  test('copies the layer parameters only', () => {
    const [fileLayer] = parseDefs(
      '<g class="layer evil" id="x" data-color="#f00" data-speed="20" data-lock="true" data-canvas-id="back" data-layer-verbal-name="Other" display="none" opacity="0.2" onclick="alert(1)" />',
    );
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    layer.setAttribute('class', 'layer');
    copyLayerParams(layer, fileLayer);

    expect(layer.getAttributeNames().sort()).toEqual(['class', 'data-color', 'data-speed']);
    expect(layer.getAttribute('class')).toBe('layer');
  });
});
