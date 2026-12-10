import { createElement } from 'react';

import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { keepFocusDuring } from '@core/app/stores/selectedElementStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import i18n from '@core/helpers/i18n';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { createLayer, getSelectionSourceLayers, moveToOtherLayer } from '@core/helpers/layer/layer-helper';
import moveElementsToLayer from '@core/helpers/layer/moveToLayer';

import type { SwatchTarget } from './barState';

export const LAYER_UNAVAILABLE_MESSAGE_KEY = 'layer-color-bar-layer-unavailable';

/** The name the "+" button of the Layers panel would give the next layer. */
const getNewLayerName = (): string => {
  const base = i18n.lang.beambox.right_panel.layer_panel.layers.layer;
  let index = 1;

  while (layerManager.hasLayer(`${base} ${index}`)) index += 1;

  return `${base} ${index}`;
};

/** Creates the layer of `color` and moves the selection into it, as one undo step. */
const moveSelectionToNewLayer = (name: string, color: string): void => {
  // createLayer clears the selection: take the elements first
  const elements = selectionManager.getSelectedElements(true).filter(Boolean);
  const batchCmd = new history.BatchCommand('Move Elements to New Layer');
  const { name: layerName } = createLayer(name, { hexCode: color, initConfig: true, parentCmd: batchCmd });
  const moveCmd = moveElementsToLayer(layerName, elements);

  if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);

  undoManager.addCommandToHistory(batchCmd);
  layerManager.setSelectedLayers([layerName]);
  selectionManager.multiSelect(elements);
};

/**
 * A click on a swatch of the layer colour bar (docs/prd/layer-color-bar.md, "What a click does").
 *
 * With objects selected they move to the layer of that colour, which is created when the document
 * has none; with nothing selected the layer becomes the current one. Every case is at most one
 * undo step, the selection is kept and keyboard focus stays on the swatch.
 */
export const applySwatch = (color: string, target: SwatchTarget): void => {
  const hasSelection = selectionManager.getSelectedElements().some(Boolean);

  if (!hasSelection) {
    if (target.type === 'new') {
      const { name } = createLayer(getNewLayerName(), { hexCode: color, initConfig: true });

      layerManager.setSelectedLayers([name]);
    } else {
      layerManager.setSelectedLayers([target.name]);
    }

    return;
  }

  if (target.type === 'blocked') {
    MessageCaller.openMessage({
      content: createElement(
        'span',
        { role: 'alert' },
        sprintf(getLayerColorBarLabels(i18n.lang).layer_unavailable, target.name),
      ),
      key: LAYER_UNAVAILABLE_MESSAGE_KEY,
      level: MessageLevel.WARNING,
    });

    return;
  }

  const sourceLayers = getSelectionSourceLayers();

  if (target.type === 'layer') {
    const targetLayer = layerManager.getLayerElementByName(target.name);

    // everything is there already: only make it the current layer, nothing to undo
    if (sourceLayers.every((layer) => layer === targetLayer)) {
      layerManager.setSelectedLayers([target.name]);

      return;
    }

    keepFocusDuring(() => moveToOtherLayer(target.name, () => {}));

    return;
  }

  const name = getNewLayerName();
  const create = () => keepFocusDuring(() => moveSelectionToNewLayer(name, color));

  // the new layer is a laser layer: objects from a printing layer get converted, so ask first,
  // with the dialog moveToOtherLayer uses, before anything is created
  if (sourceLayers.some((layer) => printingModules.has(getData(layer, 'module')!))) {
    const t = i18n.lang.beambox.right_panel.layer_panel.notification;

    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      caption: sprintf(t.moveElemFromPrintingLayerTitle, name),
      id: 'move layer',
      message: sprintf(t.moveElemFromPrintingLayerMsg, name),
      messageIcon: 'notice',
      onConfirm: create,
    });

    return;
  }

  create();
};
