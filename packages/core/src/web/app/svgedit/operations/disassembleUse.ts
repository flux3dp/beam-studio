/* global EventListener */
import alertCaller from '@core/app/actions/alert-caller';
import progressCaller from '@core/app/actions/progress-caller';
import alertConstants from '@core/app/constants/alert-constants';
import NS from '@core/app/constants/namespaces';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import layerManager from '@core/app/svgedit/layer/layerManager';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import symbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import { getVariableTextType } from '@core/helpers/variableText';
import type { HistoryActionOptions } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import { VariableTextType } from '@core/interfaces/ObjectPanel';

import currentFileManager from '../currentFileManager';
import { copyGroupIds } from '../group/crossLayerGroup';
import ungroupElement from '../group/ungroup';
import type { BatchCommand } from '../history/history';
import history from '../history/history';
import { handleHistoryActionOptions } from '../history/utils/handleHistoryActionOptions';
import selectionManager from '../selection';
import { recalculateDimensions } from '../transform/recalculate';
import { getRotationAngle, setRotationAngle } from '../transform/rotation';
import { resolveLocalHref } from '../utils/href';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

function hasValidClipPaths(root: SVGElement): boolean {
  const elementsWithClipPath = root.querySelectorAll('[clip-path]');

  for (let i = 0; i < elementsWithClipPath.length; i++) {
    const element = elementsWithClipPath[i] as SVGElement;
    const clipPathAttr = element.getAttribute('clip-path');

    if (!clipPathAttr) continue;

    const match = clipPathAttr.match(/url\(#(.+?)\)/);

    if (match) {
      const id = match[1];
      const clipPath = root.querySelector(`clipPath[id="${id}"]`);

      if (clipPath) return true;
    } else {
      element.removeAttribute('clip-path');
    }
  }

  return false;
}

export const disassembleUse = async (
  elems: null | SVGElement[] = null,
  {
    showProgress = true,
    skipConfirm = false,
    ...historyOptions
  }: HistoryActionOptions & { showProgress?: boolean; skipConfirm?: boolean } = {},
): Promise<BatchCommand | void> => {
  const {
    lang: { beambox: t },
  } = i18n;

  if (!elems) elems = selectionManager.getSelectedElements(true);

  if (!skipConfirm) {
    const confirm = await new Promise((resolve) => {
      alertCaller.popUp({
        buttonType: alertConstants.YES_NO,
        message: t.popup.disassemble_use.execute_time_warning,
        onNo: () => resolve(false),
        onYes: () => resolve(true),
        type: alertConstants.SHOW_POPUP_WARNING,
      });
    });

    if (!confirm) return;

    // Wait for alert close
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  const batchCmd = new history.BatchCommand('Disassemble Use');
  const progressId = 'disassemble-use';
  const results: SVGElement[] = [];
  let isSomeWithClipPath = false;
  let isSomeVariableText = false;

  if (showProgress) {
    progressCaller.openSteppingProgress({
      id: progressId,
      message: `${t.right_panel.object_panel.actions_panel.disassembling} - 0%`,
    });
    // Wait for progress update
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  // Let progress paint between batches. Waiting for every percentage (including
  // the initial 0% twice) adds a fixed delay even to a single, small drawing.
  let nextProgress = performance.now() + 16;

  for (let i = 0; i < elems.length; ++i) {
    const elem = elems[i];
    const allElementPercentage = Math.round((100 * i) / elems.length);

    if (showProgress && i > 0 && performance.now() >= nextProgress) {
      progressCaller.update(progressId, {
        message: `${t.right_panel.object_panel.actions_panel.ungrouping} - ${allElementPercentage}%`,
        percentage: allElementPercentage,
      });

      await new Promise((resolve) => setTimeout(resolve, 0));
      nextProgress = performance.now() + 16;
    }

    if (!elem || elem.tagName !== 'use' || isBitmapUse(elem)) continue;

    if (getVariableTextType(elem) !== VariableTextType.NONE) {
      isSomeVariableText = true;
      continue;
    }

    // Inspect the original symbol before switching the image proxy. A rejected
    // disassembly must not change the reference, layer selection or undo stack.
    const current = resolveLocalHref(elem);
    const origin = current?.getAttribute('data-origin-symbol');
    const svg = origin ? document.getElementById(origin) : current;

    if (!(svg instanceof SVGElement)) continue;

    if (hasValidClipPaths(svg)) {
      isSomeWithClipPath = true;
      continue;
    }

    const isFromNP = elem.getAttribute('data-np') === '1';
    const ratioFixed = elem.getAttribute('data-ratiofixed');
    const cmd = symbolMaker.switchImageSymbol(elem as SVGUseElement, false);

    if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);

    const { elem: layer, title: layerTitle } = getObjectLayer(elem)!;

    layerManager.setSelectedLayers([layerTitle]);

    const color = (useGlobalPreferenceStore.getState().use_layer_color ? getData(layer, 'color') : '#000') ?? '#000';
    const drawing = svgCanvas.getCurrentDrawing();
    const wireframe = elem.getAttribute('data-wireframe') === 'true';

    let transform = elem.getAttribute('transform') || '';
    const x = Number.parseFloat(elem.getAttribute('x') || '0');
    const y = Number.parseFloat(elem.getAttribute('y') || '0');
    const translate = `translate(${x},${y})`;

    transform = `${transform} ${translate}`;

    const children = [...Array.from(svg.childNodes).reverse()];
    let g = document.createElementNS(NS.SVG, 'g');

    g.setAttribute('id', svgCanvas.getNextId());
    g.setAttribute('transform', transform);
    while (children.length > 0) {
      const topChild = children.pop() as Element;
      const copy = drawing.copyElem(topChild);

      if (topChild.tagName !== 'defs') {
        g.appendChild(copy);
      }
    }

    // apply style
    const descendants = Array.from(g.querySelectorAll('*')) as Element[];
    const nodeNumbers = descendants.length;

    let currentElementPercentage = 0;

    for (let j = 0; j < descendants.length; j++) {
      const child = descendants[j];

      if (!['g', 'tspan'].includes(child.tagName) && wireframe) {
        child.setAttribute('stroke', color);
        child.setAttribute('fill', 'none');
        child.setAttribute('fill-opacity', '0');
      }

      if (isFromNP) child.setAttribute('data-np', '1');

      child.setAttribute('id', svgCanvas.getNextId());
      child.setAttribute('vector-effect', 'non-scaling-stroke');
      child.removeAttribute('stroke-width');

      child.addEventListener('mouseover', svgCanvas.handleGenerateSensorArea as EventListener);
      child.addEventListener('mouseleave', svgCanvas.handleGenerateSensorArea as EventListener);
      recalculateDimensions(child);

      if (showProgress) {
        const elementPercentage = Math.round((100 * j) / nodeNumbers);

        if (elementPercentage > currentElementPercentage && performance.now() >= nextProgress) {
          const percentage = Math.round(allElementPercentage + (0.9 * elementPercentage) / elems.length);

          progressCaller.update(progressId, {
            message: `${t.right_panel.object_panel.actions_panel.disassembling} - ${percentage}%`,
            percentage,
          });

          await new Promise((resolve) => setTimeout(resolve, 0));
          nextProgress = performance.now() + 16;
          currentElementPercentage = elementPercentage;
        }
      }
    }
    layer.appendChild(g);

    if (showProgress && performance.now() >= nextProgress) {
      const percentage = Math.round(allElementPercentage + 90 / elems.length);

      progressCaller.update(progressId, {
        message: `${t.right_panel.object_panel.actions_panel.ungrouping} - ${percentage}%`,
        percentage,
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      nextProgress = performance.now() + 16;
    }

    batchCmd.addSubCommand(new history.InsertElementCommand(g));
    batchCmd.addSubCommand(new history.RemoveElementCommand(elem, elem.nextSibling!, elem.parentNode!));
    elem.parentNode!.removeChild(elem);

    const angle = getRotationAngle(g);

    if (angle) setRotationAngle(g, 0, { addToHistory: false });

    recalculateDimensions(g);

    if (angle) setRotationAngle(g, angle, { addToHistory: false });

    // Ungroup until no nested group
    while (g.children.length === 1 && g.children[0].tagName === 'g') {
      const newG = g.children[0] as SVGGElement;

      // in case it has original layer data
      newG.removeAttribute('data-original-layer');

      const res = ungroupElement(g);

      if (res) {
        g = newG;

        const { batchCmd: cmd } = res;

        if (!cmd.isEmpty()) batchCmd.addSubCommand(cmd);
      } else {
        break;
      }
    }
    updateElementColor(g);

    const res = ungroupElement(g);
    const newElems = (res ? res.children : [g]) as SVGElement[];

    if (res && !res.batchCmd.isEmpty()) batchCmd.addSubCommand(res.batchCmd);

    if (ratioFixed) newElems.forEach((newElem) => newElem.setAttribute('data-ratiofixed', ratioFixed));

    // the pieces take the place of the <use> in its cross-layer group
    newElems.forEach((newElem) => copyGroupIds(elem, newElem));

    results.push(...newElems);
    currentFileManager.setHasUnsavedChanges(true);
  }

  // Disassembled <use> elements are detached from the DOM; anything still connected was skipped and stays selected
  selectionManager.selectOnly([...elems.filter((elem) => elem?.isConnected), ...results], true);
  selectionManager.tempGroupSelectedElements();

  if (showProgress) {
    progressCaller.update(progressId, {
      message: `${t.right_panel.object_panel.actions_panel.ungrouping} - 100%`,
      percentage: 100,
    });
    progressCaller.popById(progressId);
  }

  const warnings = [
    isSomeWithClipPath && t.popup.disassemble_use.clip_path_warning,
    isSomeVariableText && t.popup.disassemble_use.variable_text_warning,
  ].filter(Boolean);

  if (warnings.length > 0) {
    alertCaller.popUp({ message: warnings.join('\n'), type: alertConstants.SHOW_POPUP_WARNING });
  }

  handleHistoryActionOptions(batchCmd, historyOptions);

  return batchCmd;
};

export default disassembleUse;
