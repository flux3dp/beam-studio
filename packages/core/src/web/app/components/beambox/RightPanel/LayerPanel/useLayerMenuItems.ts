import type { MenuProps } from 'antd';
import { useShallow } from 'zustand/react/shallow';

import alertCaller from '@core/app/actions/alert-caller';
import { modelsWithModules } from '@core/app/actions/beambox/constant';
import alertConstants from '@core/app/constants/alert-constants';
import colorConstants from '@core/app/constants/color-constants';
import type { PrintingColors } from '@core/app/constants/color-constants';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { moveLayersToCanvas } from '@core/app/svgedit/canvases/moveLayersToCanvas';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { blockedBySymbolEdit } from '@core/app/svgedit/symbolDef/editMode/gate';
import { confirmDeleteSymbolLayers, removeSymbolsOnLayers } from '@core/app/svgedit/symbolDef/layerOps';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import { deleteLayersWithFeedback } from '@core/helpers/layer/deleteLayersWithFeedback';
import splitFullColorLayer from '@core/helpers/layer/full-color/splitFullColorLayer';
import toggleFullColorLayer from '@core/helpers/layer/full-color/toggleFullColorLayer';
import { getData } from '@core/helpers/layer/layer-config-helper';
import {
  cloneLayers,
  getLayerName,
  getLayerPosition,
  mergeLayers,
  setLayersLock,
} from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

export interface UseLayerMenuItemsProps {
  renameLayer: () => void;
  selectOnlyLayer: (name: string) => void;
}

/**
 * Layer commands shared by the layer panel's right-click menu, the row "⋯" menu button and the mobile bottom bar.
 * All of them target the current layer selection.
 */
const useLayerMenuItems = ({ renameLayer, selectOnlyLayer }: UseLayerMenuItemsProps) => {
  const lang = useI18n();
  const LANG = lang.beambox.right_panel.layer_panel;
  const workarea = useWorkarea();
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  // the other canvases of a multi-canvas document, destinations of Move to canvas
  const otherCanvases = useCanvasesStore(
    useShallow((state) => state.canvases.filter(({ id }) => id !== state.activeCanvasId)),
  );
  const layerElem = layerManager.getLayerElementByName(selectedLayers[0])!;
  const isLocked = layerElem?.getAttribute('data-lock') === 'true';

  const handleRename = () => {
    selectOnlyLayer(selectedLayers[0]);
    renameLayer();
  };

  const handleCloneLayers = () => {
    const newLayers = cloneLayers(selectedLayers);

    layerManager.setSelectedLayers(newLayers);
  };

  const handleDeleteLayers = () => {
    deleteLayersWithFeedback(selectedLayers);
  };

  const toggleLayerLocked = () => {
    selectionManager.clearSelection();
    setLayersLock(selectedLayers, !isLocked);
    layerManager.resync();
  };

  const handleMergeDown = async () => {
    const layer = selectedLayers[0];
    const layerPosition = getLayerPosition(layer);

    if (layerPosition === 0) {
      return;
    }

    const baseLayerName = layerManager.getLayerName(layerPosition - 1)!;
    const merged = await mergeLayers([layer], baseLayerName);

    if (merged) {
      selectOnlyLayer(baseLayerName);
    }
  };

  const handleMergeAll = async () => {
    const allLayerNames = layerManager.getAllLayerNames();
    const baseLayerName = await mergeLayers(allLayerNames);

    if (!baseLayerName) {
      return;
    }

    const elem = layerManager.getLayerElementByName(baseLayerName!);

    updateLayerColor(elem as SVGGElement);
    selectOnlyLayer(baseLayerName);
  };

  const handleMergeSelected = async () => {
    const currentLayerName = layerManager.getCurrentLayerName()!;
    const baseLayer = await mergeLayers(selectedLayers, currentLayerName);

    if (!baseLayer) {
      return;
    }

    const elem = layerManager.getLayerElementByName(baseLayer!);

    updateLayerColor(elem as SVGGElement);
    layerManager.setSelectedLayers([baseLayer]);
  };

  const isSelectingPrinterLayer =
    selectedLayers.length === 1 &&
    layerElem &&
    modelsWithModules.has(workarea) &&
    printingModules.has(getData(layerElem, 'module')!);
  const isFullColor = getData(layerElem, 'fullcolor');
  const isSplitLayer = getData(layerElem, 'split');

  const handleSplitColor = async () => {
    if (!isSelectingPrinterLayer || isSplitLayer) {
      return;
    }

    // the split deletes the layer, so it follows the rules of a layer delete (docs/prd/symbol.md S7)
    if (blockedBySymbolEdit()) return;

    const res = await new Promise<boolean>((resolve) => {
      alertCaller.popUp({
        buttonType: alertConstants.CONFIRM_CANCEL,
        caption: LANG.notification.splitColorTitle,
        id: 'split-color',
        message: LANG.notification.splitColorMsg,
        messageIcon: 'notice',
        onCancel: () => resolve(false),
        onConfirm: () => resolve(true),
      });
    });

    if (!res) {
      return;
    }

    const layer = selectedLayers[0];

    if (!(await confirmDeleteSymbolLayers([layer]))) return;

    const splitRes = await splitFullColorLayer(layer, { addToHistory: false });

    if (splitRes) {
      // the instance parts on the layer are in the split images now; the definitions let go of the layer
      removeSymbolsOnLayers([layer], splitRes.cmd);

      if (!splitRes.cmd.isEmpty()) undoManager.addCommandToHistory(splitRes.cmd);
    }

    layerManager.setSelectedLayers(splitRes?.newLayers.map(getLayerName) ?? []);
  };

  const handleLayerFullColor = (newColor?: string) => {
    selectionManager.clearSelection();

    if (!isSelectingPrinterLayer) {
      return;
    }

    if (
      isFullColor &&
      (newColor || !colorConstants.printingLayerColor.includes(layerElem.getAttribute('data-color') as PrintingColors))
    ) {
      layerElem.setAttribute('data-color', newColor || colorConstants.printingLayerColor[0]);
    }

    const cmd = toggleFullColorLayer(layerElem);

    if (cmd && !cmd.isEmpty()) {
      undoManager.addCommandToHistory(cmd);
    }

    layerManager.resync();
  };

  const isMultiSelecting = selectedLayers.length > 1;
  const isSelectingLast = selectedLayers.length === 1 && layerManager.getLayerName(0) === selectedLayers[0];

  // Rename, Duplicate, Lock | Merge… and printing commands | Delete (red, last)
  const items = [
    { disabled: isMultiSelecting, key: 'renameLayer', label: LANG.layers.rename, onClick: handleRename },
    { key: 'dupelayer', label: LANG.layers.dupe, onClick: handleCloneLayers },
    {
      key: 'locklayer',
      label: isLocked ? LANG.layers.unlock : LANG.layers.lock,
      onClick: toggleLayerLocked,
    },
    { type: 'divider' as const },
    {
      disabled: isMultiSelecting || isSelectingLast,
      key: 'merge_down_layer',
      label: LANG.layers.merge_down,
      onClick: handleMergeDown,
    },
    {
      disabled: isMultiSelecting,
      key: 'merge_all_layer',
      label: LANG.layers.merge_all,
      onClick: handleMergeAll,
    },
    {
      disabled: !isMultiSelecting,
      key: 'merge_selected_layer',
      label: LANG.layers.merge_selected,
      onClick: handleMergeSelected,
    },
    ...(isSelectingPrinterLayer
      ? [
          {
            disabled: isMultiSelecting || isSplitLayer,
            key: 'toggle_fullcolor_layer',
            label: isFullColor ? LANG.layers.switchToSingleColor : LANG.layers.switchToFullColor,
            onClick: () => handleLayerFullColor(),
          },
          {
            disabled: isMultiSelecting || !isFullColor,
            key: 'split_color',
            label: LANG.layers.splitFullColor,
            onClick: handleSplitColor,
          },
        ]
      : []),
    ...(otherCanvases.length > 0
      ? [
          { type: 'divider' as const },
          {
            children: otherCanvases.map(({ id, name }) => ({
              key: `move_to_canvas_${id}`,
              label: name,
              onClick: () => moveLayersToCanvas(selectedLayers, id),
            })),
            key: 'move_to_canvas',
            label: lang.beambox.right_panel.canvas_panel.move_to_canvas,
          },
        ]
      : []),
    { type: 'divider' as const },
    { danger: true, key: 'deletelayer', label: LANG.layers.del, onClick: handleDeleteLayers },
  ] satisfies MenuProps['items'];

  return {
    handleCloneLayers,
    handleDeleteLayers,
    handleLayerFullColor,
    handleMergeDown,
    handleRename,
    handleSplitColor,
    isFullColor,
    isLocked,
    isMultiSelecting,
    isSelectingLast,
    isSelectingPrinterLayer,
    isSplitLayer,
    items: items as MenuProps['items'],
    toggleLayerLocked,
  };
};

export default useLayerMenuItems;
