import { sprintf } from 'sprintf-js';
import { v4 as uuid } from 'uuid';

import dialogCaller from '@core/app/actions/dialog-caller';
import NS from '@core/app/constants/namespaces';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import selectionManager from '@core/app/svgedit/selection';
import findDefs from '@core/app/svgedit/utils/findDef';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import updateElementColor from '@core/helpers/color/updateElementColor';
import i18n from '@core/helpers/i18n';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SYMBOL_FORMAT_VERSION, SymbolAttr } from './constants';
import { getConvertBlockReason } from './convertCheck';
import type { ConvertBlockReason } from './convertCheck';
import { getSymbolDefs, getSymbolName } from './getters';
import { createInstanceGroup, getPlacementTransform, removeGroupIds } from './instance';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const getUsedNames = (): Set<string> => new Set(getSymbolDefs().map(getSymbolName));

/** "Symbol N" with the smallest N not used by another "Symbol N" of the document */
export const getDefaultSymbolName = (): string => {
  const usedNames = getUsedNames();
  const template = i18n.lang.symbol.default_name;

  for (let n = 1; ; n += 1) {
    const name = sprintf(template, n);

    if (!usedNames.has(name)) return name;
  }
};

/** `name`, or `name N` with the smallest N >= 2 that is free when `name` is already used */
export const getUniqueSymbolName = (name: string): string => {
  const usedNames = getUsedNames();

  if (!usedNames.has(name)) return name;

  for (let n = 2; ; n += 1) {
    const candidate = `${name} ${n}`;

    if (!usedNames.has(candidate)) return candidate;
  }
};

/**
 * Turns `elems` (all on one layer) into a symbol: the elements move into a new definition, offset
 * so the bbox center is the base point, and are replaced by the first instance at the same place.
 * The original elements become the first instance's children, so the drawing does not change.
 */
export const convertElementsToSymbol = (
  elems: Element[],
  name: string,
): null | { cmd: IBatchCommand; def: SVGSymbolElement; instance: SVGGElement } => {
  if (getConvertBlockReason(elems)) return null;

  const layer = getObjectLayer(elems[0] as SVGElement)!;
  const batchCmd = new history.BatchCommand('Convert to Symbol');
  const bbox = getBBoxFromElements(elems as SVGGraphicsElement[], { ignoreRotation: false });
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  // keep the document order of the elements, so the stacking inside the symbol does not change
  const ordered = Array.from(layer.elem.children).filter((child) => elems.includes(child));
  const last = ordered[ordered.length - 1];
  const defId = uuid();
  const instance = createInstanceGroup({ defId, instanceId: uuid(), transform: getPlacementTransform(cx, cy) });

  last.parentNode!.insertBefore(instance, last.nextSibling);
  batchCmd.addSubCommand(new history.InsertElementCommand(instance));

  ordered.forEach((elem) => removeGroupIds(elem, batchCmd));

  const moveCmd = moveElements(
    ordered.map(() => -cx),
    ordered.map(() => -cy),
    ordered,
    false,
    true,
  );

  if (moveCmd && !moveCmd.isEmpty()) batchCmd.addSubCommand(moveCmd);

  ordered.forEach((elem) => {
    const { nextSibling, parentNode } = elem;

    instance.appendChild(elem);
    batchCmd.addSubCommand(new history.MoveElementCommand(elem, nextSibling, parentNode!));
  });

  const def = document.createElementNS(NS.SVG, 'symbol') as SVGSymbolElement;
  const defLayerGroup = document.createElementNS(NS.SVG, 'g');

  def.id = svgCanvas.getNextId();
  def.setAttribute(SymbolAttr.def, defId);
  def.setAttribute(SymbolAttr.name, name);
  def.setAttribute(SymbolAttr.version, SYMBOL_FORMAT_VERSION);
  def.setAttribute('overflow', 'visible');
  defLayerGroup.setAttribute(SymbolAttr.defLayer, layer.title);
  ordered.forEach((elem) => defLayerGroup.appendChild(svgCanvas.getCurrentDrawing().copyElem(elem)));
  def.appendChild(defLayerGroup);
  findDefs().appendChild(def);
  batchCmd.addSubCommand(new history.InsertElementCommand(def));

  updateElementColor(instance);

  return { cmd: batchCmd, def, instance };
};

const getBlockMessage = (reason: ConvertBlockReason): string => {
  const t = i18n.lang.symbol;

  if (reason === 'multi_layer') return t.disabled_multi_layer;

  if (reason === 'contains_symbol') return t.disabled_contains_symbol;

  if (reason === 'pass_through') return t.disabled_pass_through;

  return '';
};

export const getConvertBlockMessage = (elems: Element[]): string => {
  const reason = getConvertBlockReason(elems);

  return reason ? getBlockMessage(reason) : '';
};

/** Action panel entry: asks for a name, then converts the selection */
export const convertSelectedToSymbol = async (): Promise<void> => {
  const elems = selectionManager.getSelectedElements(true).filter(Boolean) as Element[];

  if (getConvertBlockReason(elems)) {
    selectionManager.selectOnly(elems as SVGElement[], true);

    return;
  }

  const value = await dialogCaller.getPromptValue({
    caption: i18n.lang.symbol.name_caption,
    defaultValue: getDefaultSymbolName(),
  });

  if (value === null) {
    selectionManager.selectOnly(elems as SVGElement[], true);

    return;
  }

  const name = getUniqueSymbolName(value.trim() || getDefaultSymbolName());
  const res = convertElementsToSymbol(elems, name);

  if (!res) return;

  undoManager.addCommandToHistory(res.cmd);
  selectionManager.selectOnly([res.instance], true);
  svgCanvas.call('changed', [res.instance]);
};
