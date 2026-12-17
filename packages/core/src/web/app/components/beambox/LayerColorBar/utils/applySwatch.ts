import { createElement } from 'react';

import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import alertConstants from '@core/app/constants/alert-constants';
import { CanvasElements } from '@core/app/constants/canvasElements';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import { getLayerColorBarLabels } from '@core/app/lang/layerColorBarLabels';
import { keepFocusDuring } from '@core/app/stores/selectedElementStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import selectionManager from '@core/app/svgedit/selection';
import { instanceSelector } from '@core/app/svgedit/symbolDef/constants';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { getSymbolDefsOnLayers } from '@core/app/svgedit/symbolDef/layerOps';
import i18n from '@core/helpers/i18n';
import { deleteLayerByName } from '@core/helpers/layer/deleteLayer';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { createLayer, getLayerName, getObjectLayer, getSelectionSourceLayers } from '@core/helpers/layer/layer-helper';
import moveElementsToLayer, { moveWithSymbols } from '@core/helpers/layer/moveToLayer';

import type { SwatchTarget } from './barState';
import { isBarLayer } from './barState';

export const LAYER_UNAVAILABLE_MESSAGE_KEY = 'layer-color-bar-layer-unavailable';

/** The name the "+" button of the Layers panel would give the next layer. */
const getNewLayerName = (): string => {
  const base = i18n.lang.beambox.right_panel.layer_panel.layers.layer;
  let index = 1;

  while (layerManager.isLayerNameTaken(`${base} ${index}`)) index += 1;

  return `${base} ${index}`;
};

/**
 * The layer whose parameters a layer created from the bar starts from: of the given layers, the
 * current one, else the top-most. Only bar layers count — parameters copied from a printing layer
 * would make the new layer a printing layer — so it may be none, and the defaults apply.
 */
const getConfigSource = (layers: Element[]): Element | undefined => {
  const candidates = layers.filter(isBarLayer);
  const current = layerManager.getCurrentLayerElement();

  if (current && candidates.includes(current)) return current;

  // layers are stacked in document order: the one that follows the others is on top
  return candidates.reduce<Element | undefined>(
    (top, layer) => (!top || top.compareDocumentPosition(layer) & Node.DOCUMENT_POSITION_FOLLOWING ? layer : top),
    undefined,
  );
};

const isPrintingLayer = (layer: Element): boolean => printingModules.has(getData(layer, 'module')!);

/** Whether a layer still holds anything but its title and filters. */
const hasObjects = (layer: Element): boolean =>
  Array.from(layer.children).some(
    (child) => !(CanvasElements.defElems as ReadonlyArray<string>).includes(child.tagName),
  );

/**
 * Moves the selection to the layer `target` names, or to a new layer of `color` when it names
 * none, and deletes the layers the move left empty — all as one undo step. The layers the objects
 * came from held them, so none of them was empty before; the target and the last remaining layer
 * are never deleted.
 */
const moveSelection = async (
  color: string,
  target: { name: string; type: 'layer' } | { name: string; type: 'new' },
) => {
  // ungroups a multi-selection: the elements are back on their own layers before anything moves
  let elements = selectionManager.getSelectedElements(true).filter(Boolean);
  const sources = [
    ...new Set(elements.map((element) => getObjectLayer(element)?.elem).filter((layer) => layer !== undefined)),
  ];
  const batchCmd = new history.BatchCommand(
    target.type === 'new' ? 'Move Elements to New Layer' : 'Move Elements to Layer',
  );
  // createLayer clears the selection: the elements were taken first
  const prepareDestination = () =>
    target.type === 'new'
      ? createLayer(target.name, {
          configFrom: getConfigSource(sources),
          hexCode: color,
          initConfig: true,
          parentCmd: batchCmd,
        }).name
      : target.name;
  let layerName: string;

  if (elements.some((element) => element.matches(instanceSelector) || element.querySelector(instanceSelector))) {
    const result = await moveWithSymbols(elements, target.name, batchCmd, prepareDestination);

    if (!result) {
      selectionManager.multiSelect(elements);

      return;
    }

    ({ elements, layerName } = result);
  } else {
    layerName = prepareDestination();

    const moveCmd = moveElementsToLayer(layerName, elements);

    if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);
  }

  const destination = layerManager.getLayerElementByName(layerName);

  sources.forEach((layer) => {
    // Edit mode has temporarily stashed the other objects on this layer.
    if (isSymbolEditing() || layer === destination || hasObjects(layer) || layerManager.getNumLayers() <= 1) return;

    // A symbol without placed instances still needs its process settings on the next insertion.
    const name = getLayerName(layer);

    if (!getSymbolDefsOnLayers([name]).length) deleteLayerByName(name, { parentCmd: batchCmd });
  });

  if (!batchCmd.isEmpty()) undoManager.addCommandToHistory(batchCmd);

  layerManager.setSelectedLayers([layerName]);
  selectionManager.multiSelect(elements);
};

/**
 * A click on a swatch of the layer colour bar, or a pick in its Move to list
 * (docs/prd/layer-color-bar.md, "What a click does").
 *
 * With objects selected they move to the layer of that colour, which is created when the document
 * has none, and a layer the move leaves empty is deleted; with nothing selected the layer becomes
 * the current one. A layer created here starts from the parameters of the layer the objects came
 * from, or of the current layer. Every case is at most one undo step, the selection is kept and
 * keyboard focus stays where it was.
 */
export const applySwatch = (color: string, target: SwatchTarget): void => {
  const hasSelection = selectionManager.getSelectedElements().some(Boolean);

  if (!hasSelection) {
    if (target.type === 'new') {
      const current = layerManager.getCurrentLayerElement();
      const { name } = createLayer(getNewLayerName(), {
        configFrom: current ? getConfigSource([current]) : undefined,
        hexCode: color,
        initConfig: true,
      });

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
        sprintf(getLayerColorBarLabels(i18n.lang).layer_unavailable, toDisplayLayerName(target.name)),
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
  }

  const destination =
    target.type === 'layer'
      ? ({ name: target.name, type: 'layer' } as const)
      : ({ name: getNewLayerName(), type: 'new' } as const);
  const move = () => keepFocusDuring(() => moveSelection(color, destination));

  // bar layers are laser layers: objects from a printing layer get converted, so ask first, with
  // the dialog the Layers panel's move uses, before anything is created or moved
  if (sourceLayers.some(isPrintingLayer)) {
    const t = i18n.lang.beambox.right_panel.layer_panel.notification;

    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      caption: sprintf(t.moveElemFromPrintingLayerTitle, toDisplayLayerName(destination.name)),
      id: 'move layer',
      message: sprintf(t.moveElemFromPrintingLayerMsg, toDisplayLayerName(destination.name)),
      messageIcon: 'notice',
      onConfirm: move,
    });

    return;
  }

  move();
};
