import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';

jest.mock('@core/helpers/layer/layer-config-helper', () =>
  jest.requireActual('@core/helpers/layer/layer-config-helper'),
);
jest.mock('@core/helpers/layer/full-color/toggleFullColorLayer', () => jest.fn());
jest.mock('@core/helpers/addOn/innerEngraving', () => ({ isInnerEngravingActive: () => false }));

const mockLayers: Record<string, Element> = {};

jest.mock('@core/app/svgedit/layer/layerManager', () => ({
  getLayerElementByName: (name: string) => mockLayers[name] ?? null,
}));
jest.mock('@core/helpers/presets/preset-helper', () => ({
  getPresetModel: (model: string) => (model === 'fhx2rf' ? `fhx2rf_${mockWatt()}` : model),
}));

const mockWatt = () => useCanvasStore.getState().watt;

jest.mock('@core/helpers/layer-module/layer-module-helper', () => ({
  getModulesTranslations: () => ({ 1: '10W Diode Laser', 2: '20W Diode Laser', 15: 'Laser' }),
}));

import { getMachineLabel, getPickerContext, getTargetsDiode, isGuidedContext } from './pickerContext';

const addLayer = (name: string, attrs: Record<string, string> = {}) => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  Object.entries(attrs).forEach(([key, value]) => layer.setAttribute(key, value));
  mockLayers[name] = layer;

  return layer;
};

describe('pickerContext', () => {
  beforeEach(() => {
    Object.keys(mockLayers).forEach((name) => delete mockLayers[name]);
    useDocumentStore.setState({ 'enable-diode': false, workarea: 'fbm1' });
  });

  test('isGuidedContext: laser layers of non-Promark 2D documents only', () => {
    expect(isGuidedContext('fbm1', LayerModule.LASER_UNIVERSAL)).toBe(true);
    expect(isGuidedContext('ado1', LayerModule.LASER_20W_DIODE)).toBe(true);
    expect(isGuidedContext('ado1', LayerModule.PRINTER)).toBe(false);
    expect(isGuidedContext('fbm2', LayerModule.PRINTER_4C)).toBe(false);
    expect(isGuidedContext('fpm1', LayerModule.LASER_UNIVERSAL)).toBe(false);
    expect(isGuidedContext('fuv1', LayerModule.UV_WHITE_INK)).toBe(false);
    expect(isGuidedContext('fbm1', undefined)).toBe(false);
  });

  test('reads every target from its layer and skips the ones that are gone', () => {
    addLayer('Outline', { 'data-diode': '1', 'data-dpi': 'high', 'data-module': '15' });
    addLayer('Name');

    const context = getPickerContext(['Outline', 'Name', 'Deleted']);

    expect(context.targets).toEqual([
      { diode: 1, dpi: 'high', module: LayerModule.LASER_UNIVERSAL, name: 'Outline' },
      { diode: 0, dpi: 'medium', module: LayerModule.LASER_UNIVERSAL, name: 'Name' },
    ]);
    expect(context.blockReason).toBeNull();
    expect(context.module).toBe(LayerModule.LASER_UNIVERSAL);
  });

  test('refuses a selection without laser layers or with two modules', () => {
    expect(getPickerContext([]).blockReason).toBe('no_laser_layer');
    addLayer('Print', { 'data-module': String(LayerModule.PRINTER) });
    expect(getPickerContext(['Print']).blockReason).toBe('no_laser_layer');
    useDocumentStore.setState({ workarea: 'ado1' });
    addLayer('10W', { 'data-module': String(LayerModule.LASER_10W_DIODE) });
    addLayer('20W', { 'data-module': String(LayerModule.LASER_20W_DIODE) });
    expect(getPickerContext(['10W', '20W']).blockReason).toBe('mixed_modules');
    expect(getPickerContext(['10W', '20W']).module).toBeUndefined();
    expect(getPickerContext(['10W', 'Print']).blockReason).toBe('mixed_modules');
  });

  test('the signature changes with anything the review depends on', () => {
    const layer = addLayer('Outline', { 'data-dpi': 'medium' });
    const first = getPickerContext(['Outline']).signature;

    expect(getPickerContext(['Outline']).signature).toBe(first);
    layer.setAttribute('data-dpi', 'high');
    expect(getPickerContext(['Outline']).signature).not.toBe(first);
    layer.setAttribute('data-dpi', 'medium');
    useDocumentStore.setState({ 'enable-diode': true });
    expect(getPickerContext(['Outline']).signature).not.toBe(first);
    useDocumentStore.setState({ 'enable-diode': false, workarea: 'fbb2' });
    expect(getPickerContext(['Outline']).signature).not.toBe(first);
    useDocumentStore.setState({ workarea: 'fhx2rf' });
    useCanvasStore.setState({ watt: 30 } as any);

    const rf30 = getPickerContext(['Outline']).signature;

    useCanvasStore.setState({ watt: 60 } as any);
    expect(getPickerContext(['Outline']).signature).not.toBe(rf30);
  });

  test('the object modal reviews the values its form has staged', () => {
    addLayer('Outline', { 'data-dpi': 'medium' });
    expect(getPickerContext(['Outline'], { dpi: 'high' }).targets[0].dpi).toBe('high');
  });

  test('getTargetsDiode merges the targets like the panel does', () => {
    const t = (diode: number) => ({ diode, dpi: 'medium', module: LayerModule.LASER_UNIVERSAL, name: String(diode) });

    expect(getTargetsDiode([t(1), t(1)])).toEqual({ hasMultiValue: false, value: 1 });
    expect(getTargetsDiode([t(1), t(0)])).toEqual({ hasMultiValue: true, value: 1 });
    expect(getTargetsDiode([t(0)])).toEqual({ hasMultiValue: false, value: 0 });
  });

  test('getMachineLabel names the model, the HEXA RF watt and the Ador module', () => {
    expect(getMachineLabel('fbm1', LayerModule.LASER_UNIVERSAL)).toBe('beamo');
    expect(getMachineLabel('fbb2', LayerModule.LASER_UNIVERSAL)).toBe('Beambox II');
    useCanvasStore.setState({ watt: 60 } as any);
    expect(getMachineLabel('fhx2rf', LayerModule.LASER_UNIVERSAL)).toBe('HEXA RF 60W');
    expect(getMachineLabel('ado1', LayerModule.LASER_10W_DIODE)).toBe('Ador · 10W Diode Laser');
  });
});
