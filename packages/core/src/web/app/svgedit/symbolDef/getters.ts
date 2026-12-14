import findDefs from '@core/app/svgedit/utils/findDef';

import { defSelector, instanceSelector, SymbolAttr } from './constants';

export const isSymbolInstance = (elem: Element | null | undefined): elem is SVGGElement =>
  Boolean(elem && elem.tagName === 'g' && elem.hasAttribute(SymbolAttr.instance));

export const isSymbolDef = (elem: Element | null | undefined): elem is SVGSymbolElement =>
  Boolean(elem && elem.tagName === 'symbol' && elem.hasAttribute(SymbolAttr.def));

/** Every definition of the document, in `<defs>` order */
export const getSymbolDefs = (): SVGSymbolElement[] =>
  Array.from(findDefs().querySelectorAll<SVGSymbolElement>(defSelector));

export const getSymbolDef = (defId: null | string | undefined): null | SVGSymbolElement => {
  if (!defId) return null;

  return getSymbolDefs().find((def) => def.getAttribute(SymbolAttr.def) === defId) ?? null;
};

export const getSymbolName = (def: Element): string => def.getAttribute(SymbolAttr.name) ?? '';

export const getDefLayerGroups = (def: Element): SVGGElement[] =>
  Array.from(def.children).filter(
    (child): child is SVGGElement => child.tagName === 'g' && child.hasAttribute(SymbolAttr.defLayer),
  );

export const getDefLayerNames = (def: Element): string[] =>
  getDefLayerGroups(def).map((group) => group.getAttribute(SymbolAttr.defLayer)!);

/** The instance groups on the canvas, all of them or only the ones linked to `defId` */
export const getInstanceGroups = (defId?: string): SVGGElement[] => {
  const svgcontent = document.getElementById('svgcontent');

  if (!svgcontent) return [];

  const selector = defId ? `${instanceSelector}[${SymbolAttr.ref}="${defId}"]` : instanceSelector;

  return Array.from(svgcontent.querySelectorAll<SVGGElement>(selector));
};

/** Number of instances (not instance groups) linked to `defId` */
export const countInstances = (defId: string): number =>
  new Set(getInstanceGroups(defId).map((group) => group.getAttribute(SymbolAttr.instance))).size;

/** The groups of one instance, one per layer it spans */
export const getGroupsOfInstance = (instanceId: string): SVGGElement[] => {
  const svgcontent = document.getElementById('svgcontent');

  if (!svgcontent) return [];

  return Array.from(
    svgcontent.querySelectorAll<SVGGElement>(`${instanceSelector}[${SymbolAttr.instance}="${instanceId}"]`),
  );
};

/** Whether `elem` is or contains an instance */
export const containsSymbolInstance = (elem: Element): boolean =>
  isSymbolInstance(elem) || Boolean(elem.querySelector(instanceSelector));

/**
 * The parts of the one instance that `selected` is: an instance group, or the temporary group of a
 * multi-selection holding exactly all parts of one instance (docs/prd/symbol.md §5.4). Null otherwise.
 */
export const getSelectedInstanceParts = (selected: Element | null | undefined): null | SVGGElement[] => {
  if (!selected) return null;

  if (isSymbolInstance(selected)) return [selected];

  if (selected.getAttribute('data-tempgroup') !== 'true') return null;

  const members = Array.from(selected.children).filter((child) => !child.hasAttribute('data-imageborder'));
  const instanceId = members[0]?.getAttribute(SymbolAttr.instance);

  if (!instanceId || !members.every((member) => member.getAttribute(SymbolAttr.instance) === instanceId)) return null;

  return getGroupsOfInstance(instanceId).length === members.length ? (members as SVGGElement[]) : null;
};
