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
import i18n from '@core/helpers/i18n';
import { getObjectLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SYMBOL_FORMAT_VERSION, SymbolAttr } from './constants';
import { getConvertBlockReason } from './convertCheck';
import type { ConvertBlockReason } from './convertCheck';
import { copySiblingsWithNewIds } from './copyContent';
import { selectInstanceParts } from './fileSymbols';
import { getSymbolDefs, getSymbolName } from './getters';
import { createInstanceGroup, getPlacementTransform, linkInstanceParts, removeGroupIds } from './instance';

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
 * Turns `elems` into a symbol (docs/prd/symbol.md S1): the elements move into a new definition, one
 * layer group per canvas layer they are on, offset so the bbox center is the base point. They are
 * replaced by the first instance at the same place: one part per layer, holding the original
 * elements, so the drawing does not change. Parts on several layers are linked (§5.4).
 */
export const convertElementsToSymbol = (
  elems: Element[],
  name: string,
): null | { cmd: IBatchCommand; def: SVGSymbolElement; instance: SVGGElement; parts: SVGGElement[] } => {
  if (getConvertBlockReason(elems)) return null;

  const batchCmd = new history.BatchCommand('Convert to Symbol');
  const bbox = getBBoxFromElements(elems as SVGGraphicsElement[], { ignoreRotation: false });
  const cx = bbox.x + bbox.width / 2;
  const cy = bbox.y + bbox.height / 2;
  const defId = uuid();
  const instanceId = uuid();
  const def = document.createElementNS(NS.SVG, 'symbol') as SVGSymbolElement;
  const selected = new Set(elems);
  const layerElems = new Set(elems.map((elem) => getObjectLayer(elem as SVGElement)!.elem));
  // in the stacking order of the layers, as the instance parts are
  const layers = Array.from(document.querySelectorAll<SVGGElement>('#svgcontent > g.layer')).filter((layer) =>
    layerElems.has(layer),
  );
  const parts = layers.map((layer) => {
    // keep the document order of the elements, so the stacking inside the symbol does not change
    const ordered = Array.from(layer.children).filter((child) => selected.has(child));
    const last = ordered[ordered.length - 1];
    const part = createInstanceGroup({ defId, instanceId, transform: getPlacementTransform(cx, cy) });

    last.parentNode!.insertBefore(part, last.nextSibling);
    batchCmd.addSubCommand(new history.InsertElementCommand(part));
    // the instance takes the place of the elements in any cross-layer group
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

      part.appendChild(elem);
      batchCmd.addSubCommand(new history.MoveElementCommand(elem, nextSibling, parentNode!));
    });

    const defLayerGroup = document.createElementNS(NS.SVG, 'g');

    defLayerGroup.setAttribute(SymbolAttr.defLayer, layer.querySelector(':scope > title')?.textContent ?? '');
    defLayerGroup.append(...copySiblingsWithNewIds(ordered));
    def.appendChild(defLayerGroup);

    return part;
  });

  linkInstanceParts(parts, batchCmd);
  def.id = svgCanvas.getNextId();
  def.setAttribute(SymbolAttr.def, defId);
  def.setAttribute(SymbolAttr.name, name);
  def.setAttribute(SymbolAttr.version, SYMBOL_FORMAT_VERSION);
  def.setAttribute('overflow', 'visible');
  findDefs().appendChild(def);
  batchCmd.addSubCommand(new history.InsertElementCommand(def));

  return { cmd: batchCmd, def, instance: parts[0], parts };
};

const getBlockMessage = (reason: ConvertBlockReason): string => {
  const t = i18n.lang.symbol;

  if (reason === 'inner_engraving') return t.disabled_inner_engraving;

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

  // The history handler clears selection while applying each subcommand.
  // Restore it only after the complete batch has put the originals back.
  res.cmd.onAfter = () => {
    if (res.def.isConnected) selectInstanceParts(res.parts);
    else selectionManager.multiSelect(elems as SVGElement[]);
  };

  undoManager.addCommandToHistory(res.cmd);
  selectInstanceParts(res.parts);
  svgCanvas.call('changed', res.parts);
};
