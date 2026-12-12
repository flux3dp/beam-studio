import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';

const TEMP_GROUP_SELECTOR = ':scope > [data-tempgroup="true"]';

const findLayer = (scene: Element, name: null | string): Element | undefined =>
  name === null
    ? undefined
    : Array.from(scene.children).find(
        (child) => child.matches('g.layer') && child.querySelector(':scope > title')?.textContent === name,
      );

/**
 * The scene as ungrouping every multi-selection would leave it, for a capture taken in the background: the members
 * go back to their layers in a copy, so the selection on the canvas stays as it is. Returns the scene itself when
 * nothing is multi-selected.
 *
 * Mirrors `SelectionManager.ungroupTempGroup`: a member goes to the layer it came from (or the current layer) in
 * front of the sibling it was taken from, and the image borders drawn for the selection are dropped.
 */
export const withTempGroupsUngrouped = (svgcontent: Element, currentLayerName: string): Element => {
  if (!svgcontent.querySelector(TEMP_GROUP_SELECTOR)) return svgcontent;

  return copyForBackgroundSave(svgcontent, currentLayerName);
};

/** Serialization cleans up attributes and moves definitions. Never give it live editing nodes. */
export const copyForBackgroundSave = (svgcontent: Element, currentLayerName: string, defs?: Element): Element => {
  const scene = svgcontent.cloneNode(true) as Element;

  scene.querySelectorAll(TEMP_GROUP_SELECTOR).forEach((group) => {
    // a committed move, scale or rotation is already pushed into the members; one still under way is kept as drawn
    const groupTransform = group.getAttribute('transform');

    while (group.lastChild) {
      const child = group.lastChild;

      if (
        !(child instanceof Element) ||
        child.tagName === 'title' ||
        child.getAttribute('data-imageborder') === 'true'
      ) {
        child.remove();
        continue;
      }

      const layer = findLayer(scene, child.getAttribute(ORIGINAL_LAYER_ATTR)) ?? findLayer(scene, currentLayerName);
      const nextSiblingId = child.getAttribute('data-next-sibling');

      child.removeAttribute('data-next-sibling');

      if (groupTransform) {
        child.setAttribute('transform', `${groupTransform} ${child.getAttribute('transform') ?? ''}`.trim());
      }

      if (!layer) {
        // never drop artwork: an element outside every layer is gathered into one when the file is opened
        scene.insertBefore(child, group);
        continue;
      }

      const nextSibling = nextSiblingId ? Array.from(layer.children).find(({ id }) => id === nextSiblingId) : undefined;

      layer.insertBefore(child, nextSibling ?? null);
    }

    group.remove();
  });

  if (defs) scene.prepend(defs.cloneNode(true));

  return scene;
};
