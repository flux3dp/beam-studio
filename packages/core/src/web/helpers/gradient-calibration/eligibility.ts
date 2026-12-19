import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { hasRenderedTransform } from '@core/app/svgedit/utils/renderedLocalMatrix';

import { limits } from './model';

const protectedArtwork = [
  '[data-clipRect]:not([data-clipRect=""])',
  '[data-trapezoid]',
  '[data-pnc-hidden]',
  '[data-pnc-cut]',
  '[data-pass-through]',
  '[data-text-guide-layer]',
  '[data-stl]',
  '[data-fullcolor="1"]',
  '[data-fullcolor="true"]',
  '[data-ref="1"]',
  '[data-ref="true"]',
  '[display="none"]',
  '[visibility="hidden"]',
].join(',');

function visible(element: SVGElement) {
  const { style } = element;

  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    Number(style.opacity || element.getAttribute('opacity') || 1) === 1
  );
}

// A reference, switched-off, or printing bitmap must never silently become a laser pass.
// Called from the right panel as well as at the asynchronous write boundary.
export function onGradientLayer(elem: SVGElement) {
  const layer = elem.parentElement;

  if (
    !(layer instanceof SVGElement) ||
    !layer.matches('g.layer') ||
    !visible(layer) ||
    !visible(elem) ||
    layer.hasAttribute('transform') ||
    hasRenderedTransform(layer) ||
    elem.closest(protectedArtwork)
  ) {
    return false;
  }

  const bed = limits();
  const moduleId = Number(layer.getAttribute('data-module') || LayerModule.LASER_UNIVERSAL);

  return (
    bed.supported &&
    moduleId === bed.moduleId &&
    Number(layer.getAttribute('data-diode') || 0) === 0 &&
    Number(layer.getAttribute('data-repeat') || 1) > 0
  );
}
