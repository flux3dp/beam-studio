import updateElementColor from '@core/helpers/color/updateElementColor';
import * as LayerHelper from '@core/helpers/layer/layer-helper';

import layerManager from '../layer/layerManager';

/**
 * Notes on the element where it sits, before it is moved out of its layer into a transient group
 * (the temporary group of a multi-selection, the wrapper of a cross-layer group while nesting).
 */
export const rememberLayerPosition = (elem: Element): void => {
  const originalLayer = LayerHelper.getObjectLayer(elem as SVGElement);

  if (!originalLayer?.title) return;

  elem.setAttribute('data-original-layer', originalLayer.title);

  if (elem.nextSibling) {
    elem.setAttribute('data-next-sibling', (elem.nextSibling as Element).id);
  }

  // Only a cross-layer group brings along a member of a hidden layer. Outside its layer it would
  // show, so it is hidden by itself. Not display="none": that zeroes its bbox, which
  // pushGroupProperties needs when it applies a rotation.
  if (originalLayer.elem.getAttribute('display') === 'none') elem.setAttribute('visibility', 'hidden');
};

/** Puts the element back where `rememberLayerPosition` found it, or on top of the current layer. */
export const returnToLayer = (elem: Element): void => {
  const originalLayer = layerManager.getLayerElementByName(elem.getAttribute('data-original-layer')!);
  const targetLayer = originalLayer || layerManager.getCurrentLayerElement()!;
  const nextSiblingId = elem.getAttribute('data-next-sibling');
  const nextSibling = nextSiblingId ? targetLayer.querySelector(`#${nextSiblingId.replace('#', '\\#')}`) : null;

  if (nextSibling) targetLayer.insertBefore(elem, nextSibling);
  else targetLayer.appendChild(elem);

  elem.removeAttribute('data-next-sibling');
  elem.removeAttribute('visibility');
  updateElementColor(elem as SVGElement);
};
