import { sprintf } from 'sprintf-js';
import { v4 as uuid } from 'uuid';

import alertCaller from '@core/app/actions/alert-caller';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import updateLayerColor from '@core/helpers/color/updateLayerColor';
import i18n from '@core/helpers/i18n';
import { postPresetChange, toggleModuleAfterWorkareaChange } from '@core/helpers/layer/layer-config-helper';
import { showUnavailableLayer } from '@core/helpers/layer/layer-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { copySymbolLayerParams, symbolLayerKey } from '../canvasLayers';
import { SymbolAttr } from '../constants';
import { getUniqueSymbolName } from '../convertToSymbol';
import { copySiblingsWithNewIds } from '../copyContent';
import { getDefLayerGroups, getSymbolDefs, getSymbolName } from '../getters';
import { removeGroupIds } from '../instance';
import { redefineSymbol } from '../redefine';
import { escapeHtml } from '../utils/escapeHtml';

import type { ParsedSymbolFile } from './symbolFile';
import { replaceIdsInCss, replaceReferences } from './symbolFile';

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const IMAGE_SYMBOL_SUFFIX = '_image';

export type NameConflictChoice = 'cancel' | 'keep' | 'replace';
export type LayerConflictChoice = 'cancel' | 'canvas' | 'symbol';

/** docs/prd/symbol.md §5.11 B: the file already has a symbol of the same name; the preference may answer it */
export const askNameConflict = (name: string): Promise<NameConflictChoice> => {
  const t = i18n.lang.symbol;
  const preference = useGlobalPreferenceStore.getState()['symbol-name-conflict'] ?? 'ask';

  if (preference !== 'ask') return Promise.resolve(preference);

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttonLabels: [t.replace, t.keep_both, i18n.lang.alert.cancel],
      callbacks: [() => resolve('replace'), () => resolve('keep'), () => resolve('cancel')],
      id: 'symbol-name-conflict',
      message: sprintf(t.name_conflict, escapeHtml(name)),
      onClose: () => resolve('cancel'),
      primaryButtonIndex: 0,
    });
  });
};

/** docs/prd/symbol.md §5.11 A: the canvas already has a layer of the same name; the preference may answer it */
export const askLayerConflict = (layerName: string): Promise<LayerConflictChoice> => {
  const t = i18n.lang.symbol;
  const preference = useGlobalPreferenceStore.getState()['symbol-layer-conflict'] ?? 'ask';

  if (preference !== 'ask') return Promise.resolve(preference);

  return new Promise((resolve) => {
    alertCaller.popUp({
      buttonLabels: [t.use_canvas_layer, t.use_symbol_layer, i18n.lang.alert.cancel],
      callbacks: [() => resolve('canvas'), () => resolve('symbol'), () => resolve('cancel')],
      id: 'symbol-layer-conflict',
      message: sprintf(t.layer_conflict, escapeHtml(layerName)),
      onClose: () => resolve('cancel'),
      primaryButtonIndex: 0,
    });
  });
};

const getLayerTitle = (layer: Element): string => layer.querySelector(':scope > title')?.textContent ?? '';

export const copyLayerParams = (elem: SVGGElement, fileLayer: Element | undefined): void => {
  copySymbolLayerParams(elem, fileLayer);
  updateLayerColor(elem);
};

/** A new canvas layer carrying the parameters of `fileLayer` (none: default parameters) */
const createLayerFrom = (name: string, fileLayer: Element | undefined, batchCmd: IBatchCommand): string => {
  const layer = layerManager.createLayer(name, { parentCmd: batchCmd });
  const elem = layer?.getGroup();

  if (!layer || !elem) return name;

  copyLayerParams(elem, fileLayer);

  return layer.getName();
};

interface Decisions {
  /** layer name in the file → layer name on the canvas, and whether that layer is to be made */
  layers: Array<{ adopt?: boolean; create: boolean; from: string; to: string }>;
  name: NameConflictChoice;
}

/**
 * Asks every question first, so cancelling changes nothing. With `adoptLayers`, nothing is asked:
 * the canvas layers of the same name take the parameters of the file.
 */
const decide = async (
  parsed: ParsedSymbolFile,
  replaceTarget: null | SVGSymbolElement,
  adoptLayers: boolean,
): Promise<Decisions | null> => {
  const name: NameConflictChoice = replaceTarget && !adoptLayers ? await askNameConflict(parsed.name) : 'keep';

  if (name === 'cancel') return null;

  const layers: Decisions['layers'] = [];

  for (const group of getDefLayerGroups(parsed.def)) {
    const from = group.getAttribute(SymbolAttr.defLayer)!;

    const to = symbolLayerKey(from);

    if (!layerManager.getLayerByName(to)) {
      layers.push({ create: true, from, to });
      continue;
    }

    if (adoptLayers) {
      layers.push({ adopt: true, create: false, from, to });
      continue;
    }

    const choice = await askLayerConflict(toDisplayLayerName(from));

    if (choice === 'cancel') return null;

    // a new layer with the symbol parameters gets a suffixed name (§5.11 A)
    layers.push({ create: choice === 'symbol', from, to });
  }

  return { layers, name };
};

/**
 * Copies the extra defs of the file into the document under new ids, returning the id map. Every
 * id inside them is renewed too (a clipPath or gradient nested in an imported SVG symbol), so none
 * can clash with the document, and every reference follows: href, url(#…), the symbol id
 * attributes, and the CSS of an imported SVG (its selectors and url(#…)).
 */
export const addExtraDefs = (parsed: ParsedSymbolFile, batchCmd: IBatchCommand): Map<string, string> => {
  const idMap = new Map<string, string>();
  const copies = parsed.extraDefs.map((elem) => document.importNode(elem, true) as Element);
  const withIds = copies.flatMap((copy) => [copy, ...Array.from(copy.querySelectorAll('[id]'))].filter((e) => e.id));

  // the image version of an imported SVG symbol is told by its id: the id of the symbol + '_image'
  // (symbolMaker), so it follows the new id of its symbol
  const isImageSymbol = (elem: Element): boolean =>
    elem.tagName === 'symbol' && elem.id === `${elem.getAttribute('data-origin-symbol')}${IMAGE_SYMBOL_SUFFIX}`;

  withIds.forEach((elem) => {
    if (!idMap.has(elem.id) && !isImageSymbol(elem)) idMap.set(elem.id, svgCanvas.getNextId());
  });
  withIds.filter(isImageSymbol).forEach((elem) => {
    const originId = idMap.get(elem.getAttribute('data-origin-symbol')!) ?? svgCanvas.getNextId();

    idMap.set(elem.id, `${originId}${IMAGE_SYMBOL_SUFFIX}`);
  });
  withIds.forEach((elem) => {
    elem.id = idMap.get(elem.id)!;
  });
  copies.forEach((copy) => {
    replaceReferences(copy, idMap);
    [...(copy.tagName === 'style' ? [copy] : []), ...Array.from(copy.querySelectorAll('style'))].forEach((style) => {
      style.textContent = replaceIdsInCss(style.textContent ?? '', idMap);
    });
    findDefs().appendChild(copy);
    batchCmd.addSubCommand(new history.InsertElementCommand(copy));
  });

  return idMap;
};

/** The definition layer groups of the file as document nodes, with new ids and the layer names chosen */
const buildDefLayerGroups = (
  parsed: ParsedSymbolFile,
  idMap: Map<string, string>,
  layerNames: Map<string, string>,
): SVGGElement[] =>
  getDefLayerGroups(parsed.def).map((group) => {
    const copy = document.importNode(group, false) as SVGGElement;

    copy.setAttribute(SymbolAttr.defLayer, layerNames.get(group.getAttribute(SymbolAttr.defLayer)!)!);

    const children = Array.from(group.children, (child) => document.importNode(child, true));

    copySiblingsWithNewIds(children, idMap).forEach((content) => {
      removeGroupIds(content);
      copy.appendChild(content);
    });

    return copy;
  });

/**
 * Adds the symbol of a symbol file to the document (docs/prd/symbol.md §5.9, insert steps 1–3): a
 * copy of the definition under a new id, the conflicts with the canvas settled by asking (§5.11 A,
 * B), and the missing layers made with the parameters of the file. Nothing is placed.
 *
 * @param adoptLayers for a new document: ask nothing and give the layers of the same name the
 * parameters of the file
 *
 * @returns the definition the instances are to be made of, or null when the user cancelled
 */
export const addSymbolFileToDocument = async (
  parsed: ParsedSymbolFile,
  { adoptLayers = false, forPlacement = false }: { adoptLayers?: boolean; forPlacement?: boolean } = {},
): Promise<null | { cmd: IBatchCommand; defId: string }> => {
  const sameName = getSymbolDefs().find((def) => getSymbolName(def) === parsed.name) ?? null;
  const decisions = await decide(parsed, sameName, adoptLayers);

  if (!decisions) return null;

  // Check all reused layers after conflict resolution and before creating
  // any layers, definitions or replacements. A new layer is always available.
  if (forPlacement) {
    for (const { create, to } of decisions.layers) {
      if (!create && layerManager.getLayerElementByName(to)?.matches('[display="none"], [data-lock="true"]')) {
        showUnavailableLayer(to);

        return null;
      }
    }
  }

  const batchCmd = new history.BatchCommand('Add Symbol');
  const currentLayerName = layerManager.getCurrentLayerName();
  const fileLayers = new Map(parsed.layers.map((layer) => [getLayerTitle(layer), layer]));
  const layerNames = new Map<string, string>();
  let madeLayers = false;

  decisions.layers.forEach(({ adopt, create, from, to }) => {
    if (adopt) {
      // a new document of the library edit tab: no history to keep (§5.6)
      copyLayerParams(layerManager.getLayerElementByName(to)!, fileLayers.get(from));
      layerNames.set(from, to);
      madeLayers = true;
    } else if (create) {
      layerNames.set(from, createLayerFrom(to, fileLayers.get(from), batchCmd));
      madeLayers = true;
    } else {
      layerNames.set(from, to);
    }
  });

  // layers of another machine: the modules and presets are fixed the way an opened file's are
  if (madeLayers && parsed.workarea && parsed.workarea !== workareaManager.model) {
    toggleModuleAfterWorkareaChange();
    postPresetChange();
  }

  if (currentLayerName && layerManager.hasLayer(currentLayerName)) layerManager.setCurrentLayer(currentLayerName);

  const idMap = addExtraDefs(parsed, batchCmd);
  const groups = buildDefLayerGroups(parsed, idMap, layerNames);

  if (decisions.name === 'replace' && sameName) {
    await redefineSymbol(sameName, groups, batchCmd);
    layerManager.resync();

    return { cmd: batchCmd, defId: sameName.getAttribute(SymbolAttr.def)! };
  }

  const def = document.importNode(parsed.def, false) as SVGSymbolElement;
  const defId = uuid();

  def.id = svgCanvas.getNextId();
  def.setAttribute(SymbolAttr.def, defId);
  def.removeAttribute(SymbolAttr.origin);
  def.setAttribute(SymbolAttr.name, getUniqueSymbolName(parsed.name));
  groups.forEach((group) => def.appendChild(group));
  findDefs().appendChild(def);
  batchCmd.addSubCommand(new history.InsertElementCommand(def));
  layerManager.resync();

  return { cmd: batchCmd, defId };
};
