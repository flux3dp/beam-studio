jest.mock('@core/helpers/color/updateElementColor', () => jest.fn());

const mockGetLayerElementByName = jest.fn();

const mockSetSelectedLayers = jest.fn();
const mockCreateLayer = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  createLayer: (...args: any[]) => mockCreateLayer(...args),
  getLayerElementByName: (name: string) => mockGetLayerElementByName(name),
  setSelectedLayers: (...args: any[]) => mockSetSelectedLayers(...args),
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({ handlePastedRef: jest.fn() }));

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  clearSelection: jest.fn(),
  getSelectedElements: () => mockGetSelectedElements(),
}));

const mockCloneLayerConfig = jest.fn();
const mockInitLayerConfig = jest.fn();

jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  cloneLayerConfig: (...args: any[]) => mockCloneLayerConfig(...args),
  getData: (layer: Element, key: string) => (key === 'module' ? Number(layer.getAttribute('data-module')) : undefined),
  initLayerConfig: (...args: any[]) => mockInitLayerConfig(...args),
}));
jest.mock('@core/app/svgedit/symbolDef/unlinkSymbol', () => ({ unlinkInstanceGroup: jest.fn() }));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/layer/moveToLayer', () => ({ moveSelectedToLayer: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

jest.mock('./deleteLayer', () => ({ deleteLayerByName: jest.fn() }));

import alertCaller from '@core/app/actions/alert-caller';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { moveSelectedToLayer } from '@core/helpers/layer/moveToLayer';

import { confirmPrintingBoundary, createLayer, getObjectLayer, moveToOtherLayer, showMergeAlert } from './layer-helper';

describe('createLayer', () => {
  const NS = 'http://www.w3.org/2000/svg';
  let group: SVGGElement;

  beforeEach(() => {
    jest.clearAllMocks();
    group = document.createElementNS(NS, 'g');
    mockCreateLayer.mockReturnValue({
      getGroup: () => group,
      getName: () => 'Layer 2',
      setColor: (color: string) => group.setAttribute('data-color', color),
      setFullColor: jest.fn(),
    });
  });

  it('starts from the default parameters with initConfig', () => {
    createLayer('Layer 2', { hexCode: '#B53031', initConfig: true });

    expect(mockInitLayerConfig).toHaveBeenCalledWith(group);
    expect(mockCloneLayerConfig).not.toHaveBeenCalled();
    expect(group.getAttribute('data-color')).toBe('#B53031');
  });

  it('starts from another layer’s parameters with configFrom, and keeps its own colour', () => {
    const base = document.createElementNS(NS, 'g');

    // cloneLayerConfig copies data-color along with every parameter
    mockCloneLayerConfig.mockImplementation(() => group.setAttribute('data-color', '#333333'));
    createLayer('Layer 2', { configFrom: base, hexCode: '#B53031', initConfig: true });

    expect(mockCloneLayerConfig).toHaveBeenCalledWith('Layer 2', base);
    expect(mockInitLayerConfig).not.toHaveBeenCalled();
    expect(group.getAttribute('data-color')).toBe('#B53031');
  });
});

describe('getObjectLayer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML = '';
  });

  it('returns the raw layer name when it contains characters that html-escape', () => {
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer"><title>A &amp; B</title><rect id="elem" /></g></svg>';

    const elem = document.getElementById('elem') as unknown as SVGElement;
    const result = getObjectLayer(elem);

    expect(result?.title).toBe('A & B');
    expect(result?.elem).toBe(document.querySelector('g.layer'));
  });

  it('returns the layer name for a plain name', () => {
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer"><title>Layer 1</title><rect id="elem" /></g></svg>';

    const elem = document.getElementById('elem') as unknown as SVGElement;

    expect(getObjectLayer(elem)?.title).toBe('Layer 1');
  });

  it('falls back to data-original-layer when the element is not in a layer', () => {
    document.body.innerHTML =
      '<svg id="svgcontent"><g class="layer" id="layer"><title>A &amp; B</title></g>' +
      '<g><rect id="elem" data-original-layer="A &amp; B" /></g></svg>';

    const layer = document.getElementById('layer');

    mockGetLayerElementByName.mockReturnValue(layer);

    const elem = document.getElementById('elem') as unknown as SVGElement;
    const result = getObjectLayer(elem);

    expect(mockGetLayerElementByName).toHaveBeenCalledWith('A & B');
    expect(result?.elem).toBe(layer);
    expect(result?.title).toBe('A & B');
  });

  it('returns null when the element has no layer and no data-original-layer', () => {
    document.body.innerHTML = '<svg id="svgcontent"><g><rect id="elem" /></g></svg>';

    const elem = document.getElementById('elem') as unknown as SVGElement;

    expect(getObjectLayer(elem)).toBeNull();
  });
});

describe('moveToOtherLayer', () => {
  const setup = () => {
    document.body.innerHTML =
      '<svg id="svgcontent">' +
      `<g class="layer" id="laser1" data-module="${LayerModule.LASER_10W_DIODE}"><title>Laser 1</title><rect id="a" /></g>` +
      `<g class="layer" id="laser2" data-module="${LayerModule.LASER_10W_DIODE}"><title>Laser 2</title><rect id="b" /></g>` +
      `<g class="layer" id="print" data-module="${LayerModule.PRINTER}"><title>Print</title><rect id="p" /></g>` +
      '<g id="temp" data-tempgroup="true"></g>' +
      '</svg>';
    mockGetLayerElementByName.mockImplementation((name: string) =>
      document.getElementById({ 'Laser 1': 'laser1', 'Laser 2': 'laser2', Print: 'print' }[name] as string),
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    setup();
    jest.mocked(moveSelectedToLayer).mockResolvedValue(true);
  });

  it.each([
    ['data-lock', 'true'],
    ['display', 'none'],
  ])('refuses protected destinations (%s)', (key, value) => {
    document.getElementById('laser2')!.setAttribute(key, value);
    moveToOtherLayer('Laser 2', jest.fn());
    expect(moveSelectedToLayer).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
  });

  it('leaves the current layer alone if a symbol move was cancelled', async () => {
    const callback = jest.fn();

    mockGetSelectedElements.mockReturnValue([document.getElementById('a')]);
    jest.mocked(moveSelectedToLayer).mockResolvedValue(false);
    moveToOtherLayer('Laser 2', callback);
    await Promise.resolve();
    expect(callback).not.toHaveBeenCalled();
    expect(mockSetSelectedLayers).not.toHaveBeenCalled();
  });

  it('moves an ordinary selection without asking', async () => {
    const callback = jest.fn();

    mockGetSelectedElements.mockReturnValue([document.getElementById('a')]);
    moveToOtherLayer('Laser 2', callback);
    await Promise.resolve();

    expect(alertCaller.popUp).not.toHaveBeenCalled();
    expect(moveSelectedToLayer).toHaveBeenCalledWith('Laser 2');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Laser 2']);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('asks once when any temp-group member comes from a printing layer, and moves only on confirm', async () => {
    const temp = document.getElementById('temp')!;
    const fromLaser = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const fromPrint = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    const callback = jest.fn();

    fromLaser.setAttribute('data-original-layer', 'Laser 1');
    fromPrint.setAttribute('data-original-layer', 'Print');
    temp.append(fromLaser, fromPrint);
    mockGetSelectedElements.mockReturnValue([temp]);

    moveToOtherLayer('Laser 2', callback);

    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);

    const args = (alertCaller.popUp as jest.Mock).mock.calls[0][0];

    expect(args.caption).toBe('Move selected element to Laser 2 and convert it into laser element?');
    expect(args.id).toBe('move layer');
    expect(moveSelectedToLayer).not.toHaveBeenCalled();
    await args.onConfirm();
    expect(moveSelectedToLayer).toHaveBeenCalledWith('Laser 2');
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('uses the into-printing wording when laser elements go to a printing layer', () => {
    mockGetSelectedElements.mockReturnValue([document.getElementById('a'), document.getElementById('b')]);
    moveToOtherLayer('Print', jest.fn());

    expect(alertCaller.popUp).toHaveBeenCalledTimes(1);
    expect((alertCaller.popUp as jest.Mock).mock.calls[0][0].caption).toBe(
      'Move selected element to Print and convert it into printing element?',
    );
    expect(moveSelectedToLayer).not.toHaveBeenCalled();
  });
});

describe('confirmPrintingBoundary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.body.innerHTML =
      '<svg id="svgcontent">' +
      `<g class="layer" id="laser1" data-module="${LayerModule.LASER_10W_DIODE}"><title>Laser 1</title></g>` +
      `<g class="layer" id="print" data-module="${LayerModule.PRINTER}"><title>Print</title></g>` +
      '</svg>';
    mockGetLayerElementByName.mockImplementation((name: string) =>
      document.getElementById({ 'Laser 1': 'laser1', Print: 'print' }[name] as string),
    );
  });

  it('confirms at once when the given source layers do not cross the printing boundary', () => {
    const onConfirm = jest.fn();

    confirmPrintingBoundary([document.getElementById('laser1') as unknown as SVGGElement], 'Laser 1', onConfirm);

    expect(alertCaller.popUp).not.toHaveBeenCalled();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('asks with the directional wording for the given sources, not the selection', () => {
    const onConfirm = jest.fn();

    mockGetSelectedElements.mockReturnValue([]);
    confirmPrintingBoundary([document.getElementById('print') as unknown as SVGGElement], 'Laser 1', onConfirm);

    const args = (alertCaller.popUp as jest.Mock).mock.calls[0][0];

    expect(args.caption).toBe('Move selected element to Laser 1 and convert it into laser element?');
    expect(onConfirm).not.toHaveBeenCalled();
    args.onConfirm();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('showMergeAlert', () => {
  const layers: Record<string, Element> = {};
  const addLayer = (name: string, module: number) => {
    const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

    layer.setAttribute('data-module', String(module));
    layers[name] = layer;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetLayerElementByName.mockImplementation((name: string) => layers[name]);
    addLayer('Laser <1>', LayerModule.LASER_UNIVERSAL);
    addLayer('Print', LayerModule.PRINTER);
    addLayer('Laser 2', LayerModule.LASER_20W_DIODE);
  });

  it('names the base layer and its module when merging into a printing layer', async () => {
    const promise = showMergeAlert('Print', ['Laser <1>']);
    const args = (alertCaller.popUp as jest.Mock).mock.calls[0][0];

    expect(args.caption).toBe('Merge into “Print”?');
    expect(args.message).toBe(
      'The merged objects will use the settings of “Print” (Printing). The other layers will be removed.',
    );
    args.onConfirm();
    await expect(promise).resolves.toBe(true);
  });

  it('names the base layer when merging into a laser layer and escapes it in the message', async () => {
    const promise = showMergeAlert('Laser <1>', ['Print']);
    const args = (alertCaller.popUp as jest.Mock).mock.calls[0][0];

    expect(args.caption).toBe('Merge into “Laser <1>”?');
    expect(args.message).toContain('“Laser &lt;1&gt;” (Laser)');
    args.onCancel();
    await expect(promise).resolves.toBe(false);
  });

  it('refuses a merge into a locked destination before asking about printing', async () => {
    layers['Laser <1>'].setAttribute('data-lock', 'true');
    await expect(showMergeAlert('Laser <1>', ['Print'])).resolves.toBe(false);
    expect(alertCaller.popUp).toHaveBeenCalledWith({
      message: expect.stringContaining('“Laser &lt;1&gt;” is locked'),
    });
  });

  it('refuses a merge into a hidden layer even for matching modules', async () => {
    layers['Laser 2'].setAttribute('display', 'none');
    await expect(showMergeAlert('Laser 2', ['Laser <1>'])).resolves.toBe(false);
    expect(alertCaller.popUp).toHaveBeenCalledWith({
      message: expect.stringContaining('“Laser 2” is locked or hidden'),
    });
  });

  it('asks nothing when every layer is a laser layer', async () => {
    await expect(showMergeAlert('Laser <1>', ['Laser 2'])).resolves.toBe(true);
    expect(alertCaller.popUp).not.toHaveBeenCalled();
  });
});
