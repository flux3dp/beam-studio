import updateElementColor from '@core/helpers/color/updateElementColor';
import * as LayerHelper from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import history from '../history/history';
import undoManager from '../history/undoManager';
import layerManager from '../layer/layerManager';
import disassembleUse from '../operations/disassembleUse';
import selectionManager from '../selection';
import { isSymbolInstance } from '../symbolDef/getters';
import { getInstanceGroupId } from '../symbolDef/instance';
import { unlinkSelectedSymbols } from '../symbolDef/unlinkSymbol';

import {
  enterGroup,
  expandToGroups,
  getGroupMembers,
  getSplitGroupReplacements,
  getWholeGroupId,
  GROUP_ANGLES_ATTR,
  GROUP_IDS_ATTR,
  leaveGroup,
  newGroupId,
} from './crossLayerGroup';
import { ungroupElement } from './ungroup';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

// An <a> holding a single element is grouped as a whole
const unwrapLink = (elem: SVGElement): SVGElement => {
  const parent = elem.parentNode as SVGElement;

  return parent.tagName === 'a' && parent.childNodes.length === 1 ? parent : elem;
};

// Changes each member's group ids and angles as one undoable step
const changeGroups = (members: Element[], change: (member: Element) => void, text: string): IBatchCommand => {
  const batchCmd = new history.BatchCommand(text);

  members.forEach((member) => {
    const oldValues = {
      [GROUP_ANGLES_ATTR]: member.getAttribute(GROUP_ANGLES_ATTR),
      [GROUP_IDS_ATTR]: member.getAttribute(GROUP_IDS_ATTR),
    };

    change(member);
    batchCmd.addSubCommand(new history.ChangeElementCommand(member, oldValues));
  });

  return batchCmd;
};

/**
 * @param intoOneLayer always wrap the elements in a <g> in the topmost of their layers. For callers
 * that build one object out of the selection; grouping by the user keeps every element's layer.
 */
export const groupSelectedElements = (
  isSubCmd = false,
  { intoOneLayer = false }: { intoOneLayer?: boolean } = {},
): undefined | { command: IBatchCommand; group: SVGGElement } => {
  const selectedElements = selectionManager.getSelectedElements(true);

  if (selectedElements.length < 1) return;

  if (selectedElements.length === 1 && selectedElements[0].tagName === 'g') return;

  // Elements from several layers stay where they are and share a group id instead of a <g>.
  // An element that already carries ids takes the same path, so it is never wrapped in a <g>.
  const layerTitles = new Set(selectedElements.map((elem) => LayerHelper.getObjectLayer(elem)?.title));

  if (!intoOneLayer && (layerTitles.size > 1 || selectedElements.some((elem) => elem.hasAttribute(GROUP_IDS_ATTR)))) {
    const groupId = newGroupId();
    const replacements = getSplitGroupReplacements(groupId);
    const command = changeGroups(
      expandToGroups(selectedElements),
      (member) => enterGroup(member, groupId, replacements),
      'Group Elements',
    );

    if (!isSubCmd) undoManager.addCommandToHistory(command);

    selectionManager.multiSelect(selectedElements);

    // the temporary group stands in for the <g> that same-layer grouping returns
    return { command, group: selectionManager.getSelectedElements()[0] as SVGGElement };
  }

  const batchCmd = new history.BatchCommand('Group Elements');
  let elems = selectedElements.map(unwrapLink);
  const layerNames: string[] = [];

  elems.forEach((elem) => {
    const layer = LayerHelper.getObjectLayer(elem);

    if (layer) {
      layerNames.push(layer.title);
      elem.setAttribute('data-original-layer', layer.title);
    }
  });

  if (layerNames.length > 0) {
    const sortedLayerNames = LayerHelper.sortLayerNamesByPosition([...new Set(layerNames)]);

    layerManager.setCurrentLayer(sortedLayerNames[sortedLayerNames.length - 1]);
  }

  // create and insert the group element
  const group = svgCanvas.addSvgElementFromJson({
    attr: { 'data-ratiofixed': true, id: svgCanvas.getNextId() },
    element: 'g',
  }) as SVGGElement;

  // Preserve the topmost member's slot and the members' paint order, even
  // when they were selected in reverse. Record the final anchor for redo.
  const parent = group.parentElement;

  if (parent && elems.every((elem) => elem.parentElement === parent)) {
    const selected = new Set<Element>(elems);
    const ordered = Array.from(parent.children).filter((child): child is SVGElement => selected.has(child));
    const top = ordered.at(-1);

    if (top) {
      parent.insertBefore(group, top.nextSibling);
      elems = ordered;
    }
  }

  batchCmd.addSubCommand(new history.InsertElementCommand(group));

  elems.forEach((elem) => {
    const { nextSibling, parentNode } = elem;

    group.appendChild(elem);
    batchCmd.addSubCommand(new history.MoveElementCommand(elem, nextSibling, parentNode!));
  });

  if (!batchCmd.isEmpty() && !isSubCmd) undoManager.addCommandToHistory(batchCmd);

  updateElementColor(group, { preserveFillOpacity: true, preserveStrokeWidth: true });

  // update selection
  selectionManager.selectOnly([group], true);

  return { command: batchCmd, group };
};

/**
 * Unwraps the selected group (g). This requires significant recalculations to apply the group's
 * transforms, etc to its children. A selected <use> is disassembled instead.
 */
export const ungroupSelectedElement = (
  isSubCmd = false,
): undefined | { batchCmd: IBatchCommand; children: Element[] } => {
  const selectedElements = selectionManager.getSelectedElements(true);
  const g = selectedElements[0];

  if (!g) return;

  const groupId = getWholeGroupId(selectedElements);

  // the innermost id of an instance's parts only links them: ungrouping there unlinks the instance
  // (docs/prd/symbol.md §5.4)
  if (groupId && !(isSymbolInstance(g) && groupId === getInstanceGroupId(selectedElements))) {
    const replacements = getSplitGroupReplacements();

    // a cross-layer group: drop its id from every member
    const batchCmd = changeGroups(
      getGroupMembers(groupId),
      (member) => leaveGroup(member, groupId, replacements),
      'Ungroup Elements',
    );

    if (!isSubCmd) undoManager.addCommandToHistory(batchCmd);

    selectionManager.multiSelect(selectedElements);

    return { batchCmd, children: selectedElements };
  }

  if (g.tagName === 'use') {
    disassembleUse([g]);

    return;
  }

  // ungrouping an instance unlinks it (docs/prd/symbol.md §5.4)
  if (isSymbolInstance(g)) {
    unlinkSelectedSymbols();

    return;
  }

  const res = ungroupElement(g);

  if (!res) return;

  selectionManager.multiSelect(res.children as SVGElement[]);

  if (!res.batchCmd.isEmpty() && !isSubCmd) undoManager.addCommandToHistory(res.batchCmd);

  return res;
};
