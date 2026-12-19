import { clickSelect } from '@core/app/actions/canvas/clickSelect';
import { getMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { keepFocusDuring } from '@core/app/stores/selectedElementStore';
import autoAlign from '@core/app/svgedit/autoAlign';
import { getOutermostGroupId } from '@core/app/svgedit/group/crossLayerGroup';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';

/**
 * What the editor has selected, as artwork: the members of a 2D multi-selection's temporary group,
 * or the selected elements themselves. Reads only; never dismantles the temporary group.
 */
export const getSelectedArtwork = (): Element[] => {
  const selected = selectionManager.getSelectedElements().filter((element) => element?.parentNode);
  const [first] = selected;

  if (first?.getAttribute('data-tempgroup') === 'true') {
    return Array.from(first.children).filter(
      (child) => child.getAttribute('data-imageborder') !== 'true' && child.tagName.toLowerCase() !== 'title',
    );
  }

  return selected;
};

/**
 * Leave a drawing tool, text editing or node editing the way the Select tool does before the list
 * changes the selection. False when the editor refuses (a tutorial step waiting for a drawing).
 */
const enterSelectMode = (): boolean => {
  if (getMouseMode() === 'select') return true;

  clickSelect(false);

  return getMouseMode() === 'select';
};

/**
 * Make `elements` the editor's selection, as the canvas would: one object selects with its grips and
 * makes its layer current; several go through the multi-selection with its temporary group; none
 * clears it. Keyboard focus stays in the list. The panel never writes the selected-element store
 * itself: it follows whatever the editor reports back.
 */
export const applySelection = (elements: SVGElement[]): boolean => {
  if (!enterSelectMode()) return false;

  keepFocusDuring(() => {
    autoAlign.batchSelectionChanges(() => {
      if (elements.length === 0) {
        selectionManager.clearSelection();
      } else if (elements.length === 1 && !getOutermostGroupId(elements[0])) {
        selectionManager.selectOnly(elements, true);

        const layer = getObjectLayer(elements[0]);

        if (layer && layer.elem !== layerManager.getCurrentLayerElement()) {
          layerManager.setSelectedLayers([layer.title]);
        }
      } else {
        selectionManager.multiSelect(elements);
      }
    });
  });

  return true;
};
