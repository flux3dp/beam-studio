const mockGetLayerElementByName = jest.fn();

const mockSetSelectedLayers = jest.fn();

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => mockGetLayerElementByName(name),
  setSelectedLayers: (...args: any[]) => mockSetSelectedLayers(...args),
}));

jest.mock('@core/app/actions/alert-caller', () => ({ popUp: jest.fn() }));
jest.mock('@core/app/svgedit/history/undoManager', () => ({ addCommandToHistory: jest.fn() }));
jest.mock('@core/app/svgedit/operations/clipboard', () => ({ handlePastedRef: jest.fn() }));

const mockGetSelectedElements = jest.fn();

jest.mock('@core/app/svgedit/selection', () => ({
  getSelectedElements: () => mockGetSelectedElements(),
}));
jest.mock('@core/helpers/layer/layer-config-helper', () => ({
  getData: (layer: Element, key: string) => (key === 'module' ? Number(layer.getAttribute('data-module')) : undefined),
}));
jest.mock('@core/helpers/color/updateLayerColor', () => jest.fn());
jest.mock('@core/helpers/color/updateLayerColorFilter', () => jest.fn());
jest.mock('@core/helpers/layer/moveToLayer', () => ({ moveSelectedToLayer: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));

jest.mock('./deleteLayer', () => ({ deleteLayerByName: jest.fn() }));

import alertCaller from '@core/app/actions/alert-caller';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { moveSelectedToLayer } from '@core/helpers/layer/moveToLayer';

import { getObjectLayer, moveToOtherLayer } from './layer-helper';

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
  });

  it('moves an ordinary selection without asking', () => {
    const callback = jest.fn();

    mockGetSelectedElements.mockReturnValue([document.getElementById('a')]);
    moveToOtherLayer('Laser 2', callback);

    expect(alertCaller.popUp).not.toHaveBeenCalled();
    expect(moveSelectedToLayer).toHaveBeenCalledWith('Laser 2');
    expect(mockSetSelectedLayers).toHaveBeenCalledWith(['Laser 2']);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it('asks once when any temp-group member comes from a printing layer, and moves only on confirm', () => {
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
    args.onConfirm();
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
