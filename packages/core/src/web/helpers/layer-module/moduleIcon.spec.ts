import { LayerModule } from '@core/app/constants/layer-module/layer-modules';

import { getModuleIcon, getModuleIconKind, moduleIcons } from './moduleIcon';

describe('test moduleIcon', () => {
  test.each([
    [LayerModule.LASER_UNIVERSAL, 'laser'],
    [LayerModule.LASER_10W_DIODE, 'laser'],
    [LayerModule.LASER_20W_DIODE, 'laser'],
    [undefined, 'laser'],
    [LayerModule.LASER_1064, 'infrared'],
    [LayerModule.PRINTER, 'print'],
    [LayerModule.PRINTER_4C, 'print'],
    [LayerModule.UV_WHITE_INK, 'uvWhiteInk'],
    [LayerModule.UV_VARNISH, 'uvVarnish'],
    [LayerModule.UV_PRINT, 'uvPrint'],
  ])('module %p is shown as %s', (module, kind) => {
    expect(getModuleIconKind(module)).toBe(kind);
    expect(getModuleIcon(module)).toBe(moduleIcons[kind]);
  });

  test('a reference layer shows the reference icon unless it is a UV print layer', () => {
    expect(getModuleIconKind(LayerModule.LASER_UNIVERSAL, { isRef: true })).toBe('ref');
    expect(getModuleIconKind(LayerModule.PRINTER_4C, { isRef: true })).toBe('ref');
    expect(getModuleIconKind(LayerModule.UV_PRINT, { isRef: true })).toBe('uvPrint');
  });
});
