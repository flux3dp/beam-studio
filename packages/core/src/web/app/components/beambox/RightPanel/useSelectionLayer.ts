import { useCallback, useMemo } from 'react';

import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getObjectLayer, moveToOtherLayer } from '@core/helpers/layer/layer-helper';

export interface SelectionLayer {
  /** The layer every selected object is on; null when nothing is selected, when mixed or unknown. */
  currentLayer: null | string;
  hasSelection: boolean;
  /** The selected objects sit on more than one layer. */
  isMixed: boolean;
  /** All layers in layer-panel order (top first). */
  layerNames: string[];
  /** Move the whole selection to `destLayer`; does nothing when it is already all there. */
  moveTo: (destLayer: string) => void;
}

const getLayerNamesOf = (selectedElement: Element, selectedElements: Element[], isStl: boolean): Set<string> => {
  // 3D objects: their projection rects sit in the layers
  if (isStl) {
    return new Set(
      selectedElements
        .map((elem) => getObjectLayer(elem as SVGElement)?.title)
        .filter((name): name is string => name !== undefined),
    );
  }

  if (selectedElement.getAttribute('data-tempgroup') === 'true') {
    return new Set(
      ([...selectedElement.childNodes] as SVGElement[])
        .filter((elem) => elem?.getAttribute('data-imageborder') !== 'true')
        .map((elem) => elem.getAttribute('data-original-layer'))
        .filter((name): name is string => !!name),
    );
  }

  const title = getObjectLayer(selectedElement as SVGElement)?.title;

  return new Set(title !== undefined ? [title] : []);
};

/**
 * Which layer the current selection is on, and a way to move it to another one. Shared by the
 * Layers tab's "Move elements to" block and the Objects panel's Layer row.
 */
const useSelectionLayer = (): SelectionLayer => {
  const selectedElement = useSelectedElementStore((state) => state.selectedElement);
  const selectedElements = useSelectedElementStore((state) => state.selectedElements);
  const nodeType = useSelectedElementStore((state) => state.nodeType);
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  // re-resolve after layer rebuilds (rename, resync) and after any history step (move, undo, redo)
  const layers = useLayerStore((state) => state.layers);
  const historyVersion = useHistoryStore((state) => state.version);
  const isStl = nodeType === 'stl' || nodeType === 'stl_multi';

  const { currentLayer, isMixed } = useMemo(() => {
    if (!selectedElement) return { currentLayer: null, isMixed: false };

    const names = getLayerNamesOf(selectedElement, selectedElements, isStl);

    if (names.size === 1) return { currentLayer: [...names][0], isMixed: false };

    return { currentLayer: null, isMixed: names.size > 1 };
    // eslint-disable-next-line hooks/exhaustive-deps -- re-resolve when layers or history change
  }, [selectedElement, selectedElements, isStl, selectedLayers, layers, historyVersion]);

  const layerNames = [...layerManager.getAllLayerNames()].reverse();

  const moveTo = useCallback(
    (destLayer: string) => {
      if (!isMixed && destLayer === currentLayer) return;

      moveToOtherLayer(destLayer, () => {});
    },
    [currentLayer, isMixed],
  );

  return { currentLayer, hasSelection: !!selectedElement, isMixed, layerNames, moveTo };
};

export default useSelectionLayer;
