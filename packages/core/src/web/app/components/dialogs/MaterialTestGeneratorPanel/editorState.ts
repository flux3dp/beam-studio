import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';

export interface EditorState {
  /** puts the selection, the layer selection and (when captured) the 2D view back */
  restore: () => void;
}

/**
 * Captures what the material test preview may change in the editor besides the document, so that
 * Cancel can leave the editor as it was before the dialog opened.
 *
 * @param withView also capture the 2D zoom and scroll (the 3D panel keeps its own camera)
 */
export const captureEditorState = ({ withView }: { withView: boolean }): EditorState => {
  const selected = [...selectionManager.getSelectedElements()].filter(Boolean);
  const selectedLayers = [...layerManager.getSelectedLayers()];
  const currentLayer = layerManager.getCurrentLayerName();
  const workarea = document.getElementById('workarea');
  const view = withView
    ? { scrollLeft: workarea?.scrollLeft ?? 0, scrollTop: workarea?.scrollTop ?? 0, zoom: workareaManager.zoomRatio }
    : null;

  return {
    restore: () => {
      const stillThere = selected.filter((elem) => elem.isConnected);

      if (stillThere.length > 0) selectionManager.selectOnly(stillThere);
      else selectionManager.clearSelection();

      const layers = selectedLayers.filter((name) => layerManager.getLayerByName(name));

      if (layers.length > 0) {
        layerManager.setSelectedLayers(
          layers,
          currentLayer && layers.includes(currentLayer) ? currentLayer : undefined,
        );
      }

      if (view) {
        workareaManager.zoom(view.zoom);

        if (workarea) {
          workarea.scrollLeft = view.scrollLeft;
          workarea.scrollTop = view.scrollTop;
        }
      }
    },
  };
};
