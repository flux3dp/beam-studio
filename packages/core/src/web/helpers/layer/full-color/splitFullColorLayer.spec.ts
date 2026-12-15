import progressCaller from '@core/app/actions/progress-caller';
import { PrintingColors } from '@core/app/constants/color-constants';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { bitmapSource, href } from '@core/app/svgedit/bitmapInstances/model';
import { expandBitmapUses, referencedBitmapImages } from '@core/app/svgedit/bitmapInstances/scene';
import { InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import updateImageDisplay from '@core/helpers/image/updateImageDisplay';
import layerToImage from '@core/helpers/layer/layerToImage';
import type { IBatchCommand } from '@core/interfaces/IHistory';

const mockLayer = (name: string) => document.getElementById(name)!;

jest.unmock('@core/helpers/layer/layer-config-helper');
jest.mock('@core/app/actions/progress-caller', () => ({ openNonstopProgress: jest.fn(), popById: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getAllLayers: () =>
    Array.from(document.querySelectorAll('g.layer'), (group) => ({ getGroup: () => group, getName: () => group.id })),
  getCurrentLayerName: () => 'first',
  getLayerByName: (name: string) => ({ getGroup: () => mockLayer(name) }),
  getLayerElementByName: (name: string) => mockLayer(name),
  getSelectedLayers: () => ['first', 'second'],
  identifyLayers: jest.fn(),
  removeLayerByName: (name: string, { parentCmd }: { parentCmd: IBatchCommand }) => {
    const group = mockLayer(name);
    const command = new RemoveElementCommand(group, group.nextSibling, group.parentNode!);

    command.apply();
    parentCmd.addSubCommand(command);

    return command;
  },
  setSelectedLayers: jest.fn(),
}));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/app/svgedit/symbolDef/layerOps', () => ({}));
jest.mock('@core/app/svgedit/stl/sync', () => ({ collectStlObjects: () => [] }));
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/image/updateImageDisplay', () => jest.fn());
jest.mock('@core/helpers/layer/layer-helper', () => ({
  cloneLayer: (name: string, { parentCmd }: { parentCmd: IBatchCommand }) => {
    const elem = mockLayer(name).cloneNode(false) as Element;

    elem.id = name + '-split';
    mockLayer('svgcontent').appendChild(elem);
    parentCmd.addSubCommand(new InsertElementCommand(elem));

    return { elem };
  },
}));
jest.mock('@core/helpers/layer/layerToImage', () => jest.fn());
jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({}));
jest.mock('@core/helpers/presets/preset-helper', () => ({}));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (cb: (value: unknown) => void) => cb({ Canvas: { getNextId: () => 'generated' } }),
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbol: jest.fn() }));
jest.mock('./splitColor', () => jest.fn());

import splitColor from './splitColor';
import splitFullColorLayer, { tempSplitFullColorLayers } from './splitFullColorLayer';

const reflected = 'rotate(30 60 20) matrix(-1 0 0 1 120 0)';
const raster = { bbox: { height: 40, width: 120, x: 0, y: 0 }, rgbBlob: new Blob() };
const mockRasterize = jest.mocked(layerToImage);
const mockRender = jest.mocked(updateImageDisplay);
const mockRepaint = jest.mocked(updateLayerColor);
const mockSplit = jest.mocked(splitColor);

beforeEach(() => {
  jest.clearAllMocks();
  useDocumentStore.setState({ workarea: 'ado1' });
  window.svgedit.transformlist = { removeElementFromListMap: jest.fn() };

  let counter = 0;

  URL.createObjectURL = jest.fn(() => 'blob:generated-' + ++counter);
  URL.revokeObjectURL = jest.fn();
  document.body.innerHTML = `
    <svg id="svg_defs"><defs>
      <symbol id="color" data-bitmap="1"><image id="rgb" href="data:image/png;base64,RGB"/></symbol>
      <symbol id="gray" data-bitmap="1"><image id="mono" href="data:image/png;base64,MONO"/></symbol>
    </defs></svg>
    <svg id="svgcontent">
      <g class="layer" id="first" data-fullcolor="1" data-module="${LayerModule.PRINTER_4C}">
        <use id="copy" data-bitmap="1" href="#color" transform="${reflected}"/>
      </g>
      <g class="layer" id="hidden" display="none"><use data-bitmap="1" id="other" href="#gray"/></g>
      <g class="layer" id="second" data-fullcolor="1" data-module="${LayerModule.PRINTER}">
        <use id="peer" data-bitmap="1" href="#color"/>
      </g>
    </svg>`;
  mockLayer('rgb').setAttribute('origImage', 'blob:original');
  mockRasterize.mockImplementation(async (layer) => {
    const copy = layer.cloneNode(true) as Element;

    expandBitmapUses(copy, true);
    expect(href(copy.querySelector('image')!)).toBe('data:image/png;base64,RGB');

    if (layer.id === 'first') expect(copy.querySelector('#copy')?.getAttribute('transform')).toBe(reflected);

    return raster;
  });
  mockRender.mockResolvedValue(undefined);
  mockRepaint.mockResolvedValue(undefined);
  mockSplit.mockResolvedValue([
    { color: PrintingColors.WHITE, data: null },
    { color: PrintingColors.BLACK, data: new Blob() },
  ]);
});

const checkOriginals = () => {
  const original = mockLayer('rgb');
  const mono = mockLayer('mono');
  const layers = Array.from(mockLayer('svgcontent').children);

  return () => {
    const restored = mockLayer('svgcontent').children;

    expect(restored).toHaveLength(layers.length);
    layers.forEach((layer, index) => expect(restored.item(index)).toBe(layer));
    expect(bitmapSource(mockLayer('copy'))).toBe(original);
    expect(bitmapSource(mockLayer('peer'))).toBe(original);
    expect(bitmapSource(mockLayer('other'))).toBe(mono);
    expect(original.getAttribute('origImage')).toBe('blob:original');
    expect(referencedBitmapImages(mockLayer('svgcontent'))).toEqual([original, mono]);
    expect(layerManager.setSelectedLayers).toHaveBeenCalledWith(['first', 'second'], 'first');
    expect(undoManager.addCommandToHistory).not.toHaveBeenCalled();

    const generated = jest.mocked(URL.createObjectURL).mock.results.map(({ value }) => [value]);

    expect(jest.mocked(URL.revokeObjectURL).mock.calls).toEqual(generated);
  };
};

test('two previews restore shared full-color sources, hidden mono artwork and original order', async () => {
  const verify = checkOriginals();

  for (let i = 0; i < 2; i++) {
    const revert = await tempSplitFullColorLayers();

    expect(document.querySelectorAll('g[data-split="1"]')).toHaveLength(2);
    expect(bitmapSource(mockLayer('other'))).toBe(mockLayer('mono'));
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(i * 2);
    revert();
    verify();
    revert();
    verify();
  }

  expect(mockRasterize).toHaveBeenCalledTimes(4);
});

test.each(['cancel', 'render', 'repaint'])(
  'rolling back a second layer after %s restores both originals',
  async (stage) => {
    const verify = checkOriginals();
    const error = new Error(stage);

    if (stage === 'cancel') mockRasterize.mockResolvedValueOnce(raster).mockRejectedValueOnce(error);
    else if (stage === 'render') mockRender.mockResolvedValueOnce(undefined).mockRejectedValueOnce(error);
    else mockRepaint.mockResolvedValueOnce(undefined).mockRejectedValueOnce(error);

    await expect(tempSplitFullColorLayers()).rejects.toBe(error);
    verify();
    expect(progressCaller.popById).toHaveBeenCalledTimes(2);

    const revert = await tempSplitFullColorLayers();

    revert();
    verify();
  },
);

test('a permanent split releases the last definition and undo restores it in one step', async () => {
  const original = mockLayer('rgb');

  mockLayer('second').remove();

  const result = await splitFullColorLayer('first');

  expect(undoManager.addCommandToHistory).toHaveBeenCalledTimes(1);
  expect(undoManager.addCommandToHistory).toHaveBeenCalledWith(result!.cmd);
  expect(original.isConnected).toBe(false);
  result!.cmd.unapply(undefined);
  expect(bitmapSource(mockLayer('copy'))).toBe(original);
  result!.cmd.apply(undefined);
  expect(original.isConnected).toBe(false);
  expect(result!.newLayers[0].isConnected).toBe(true);
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
});
