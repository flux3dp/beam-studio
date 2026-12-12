import presprayArea from '@core/app/actions/canvas/prespray-area';
import { PRINT_AND_CUT_HIDDEN_ATTR } from '@core/app/components/dialogs/PrintAndCut/constants';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import history from '@core/app/svgedit/history/history';
import { handleHistoryActionOptions } from '@core/app/svgedit/history/utils/handleHistoryActionOptions';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import type { HistoryActionOptions } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { getSVGAsync } from '../svg-editor-helper';

let svgcanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgcanvas = globalSVG.Canvas;
});

export const setLayerVisibility = (layerName: string, value: boolean, opts?: HistoryActionOptions): void => {
  const batchCmd = new history.BatchCommand('Set Layer Visibility');
  const layerObject = layerManager.getLayerByName(layerName);

  if (!layerObject) return;

  const res = layerObject.setVisible(value, { parentCmd: batchCmd });

  // Value not changed
  if (!res) return;

  // a manual toggle strips print-and-cut's still-content marker (undo restores it)
  const stripTagCmd = changeAttribute(layerObject.getGroup(), { [PRINT_AND_CUT_HIDDEN_ATTR]: null });

  if (stripTagCmd) batchCmd.addSubCommand(stripTagCmd);

  const updateDisplay = () => {
    presprayArea.togglePresprayArea();

    // 3D meshes read their visibility from the owning layer in the DOM and re-render only on a
    // layer store update, so publish the attribute change
    if (isInnerEngravingActive()) layerManager.resync();
  };

  updateDisplay();
  batchCmd.onAfter = updateDisplay;

  handleHistoryActionOptions(batchCmd, opts);

  // A multi-selection holds its elements outside their layers, where the layer's display does not
  // reach them (a cross-layer group can even hold members of a hidden layer), so it is dropped.
  if (layerObject === layerManager.getCurrentLayer() || selectionManager.isMultiSelecting) {
    selectionManager.clearSelection();
    svgcanvas.pathActions.clear();
  }
};
