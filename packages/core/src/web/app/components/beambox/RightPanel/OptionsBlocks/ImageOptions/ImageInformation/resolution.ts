import { dpmm } from '@core/app/actions/beambox/constant';
import { printingModules, UVModules } from '@core/app/constants/layer-module/layer-modules';
import { dpiValueMap, getPrintingDpmm } from '@core/app/constants/resolutions';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { svgLength } from '@core/app/svgedit/transform/svgLength';
import { getData } from '@core/helpers/layer/layer-config-helper';

export interface Size {
  height: number;
  width: number;
}

export function layerDpi(layer: Element | null) {
  if (!layer) return;

  const module = getData(layer, 'module');

  if (module && (printingModules.has(module) || UVModules.has(module))) {
    return Math.round(getPrintingDpmm(module) * 25.4);
  }

  // Match DpiBlock's displayed values, including 250 DPI for Medium.
  return dpiValueMap[getData(layer, 'dpi') ?? 'medium'];
}

export function frameSize(element: SVGGraphicsElement): Size {
  const { a, b, c, d } = matrixToCanvas(element);
  const box = element.style.width || element.style.height ? element.getBBox() : null;

  return {
    height: ((box?.height ?? svgLength(element, 'height')) * Math.hypot(c, d)) / dpmm,
    width: ((box?.width ?? svgLength(element, 'width')) * Math.hypot(a, b)) / dpmm,
  };
}

export function resolution(pixels: Size, mm: Size, target?: number) {
  const x = (pixels.width * 25.4) / mm.width;
  const y = (pixels.height * 25.4) / mm.height;

  if (!(x > 0 && y > 0 && Number.isFinite(x) && Number.isFinite(y))) return null;

  const min = Math.min(x, y);
  // Ignore only floating-point noise at equality. Never round a sub-target DPI up to green.
  const status = !target ? 'unknown' : min + 1e-7 < target ? 'low' : 'ok';

  return { min, status, x, y } as const;
}
