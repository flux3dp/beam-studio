import { match } from 'ts-pattern';

import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';

/** The icons a layer's module is shown with, in the layer list and the module select */
export const moduleIcons = {
  infrared: LayerPanelIcons.Infrared,
  laser: LayerPanelIcons.Laser,
  print: LayerPanelIcons.Print,
  ref: LayerPanelIcons.Ref,
  uvPrint: LayerPanelIcons.UvPrint,
  uvVarnish: LayerPanelIcons.UvVarnish,
  uvWhiteInk: LayerPanelIcons.UvWhiteInk,
} as const;

export type ModuleIconKind = keyof typeof moduleIcons;

/**
 * Which icon a module is shown with. A pass-through reference layer (`isRef`) shows the reference icon
 * whatever its module, except a UV print layer.
 */
export const getModuleIconKind = (
  module: LayerModuleType | null | undefined,
  { isRef = false }: { isRef?: boolean } = {},
): ModuleIconKind =>
  match<LayerModuleType | null | undefined, ModuleIconKind>(module)
    .with(LayerModule.UV_PRINT, () => 'uvPrint')
    .when(
      () => isRef,
      () => 'ref',
    )
    .with(LayerModule.PRINTER, LayerModule.PRINTER_4C, () => 'print')
    .with(LayerModule.LASER_1064, () => 'infrared')
    .with(LayerModule.UV_WHITE_INK, () => 'uvWhiteInk')
    .with(LayerModule.UV_VARNISH, () => 'uvVarnish')
    // the diode, CO2 and universal lasers, and a layer without a module
    .otherwise(() => 'laser');

export const getModuleIcon = (
  module: LayerModuleType | null | undefined,
  options?: { isRef?: boolean },
): (typeof moduleIcons)[ModuleIconKind] => moduleIcons[getModuleIconKind(module, options)];
