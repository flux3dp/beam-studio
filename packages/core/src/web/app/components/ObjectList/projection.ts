import { getDerivedData } from '@core/app/stores/selectedElementStore';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import { is3dProjection } from '@core/app/svgedit/stl/getters';
import { getTextContent } from '@core/app/svgedit/text/textedit/getters';
import type { ILang } from '@core/interfaces/ILang';

import type { ScopedLayer } from './scope';
import type { GlyphKind, LayerEntry, ObjectEntry, Projection } from './types';

type TagNames = ILang['topbar']['tag_names'];

/** Graphics a layer can hold directly; everything else (title, defs, metadata...) is not artwork */
const ARTWORK_TAGS = new Set([
  'a',
  'circle',
  'ellipse',
  'g',
  'image',
  'line',
  'path',
  'polygon',
  'polyline',
  'rect',
  'text',
  'use',
]);

/** Cap the fallback caption only. Search and rename still need the original content. */
const TEXT_LIMIT = 200;

let nextSessionNumber = 1;
const sessionNumbers = new WeakMap<Element, number>();

/** A number that identifies the element for this session only; nothing is written to the document */
export const getSessionNumber = (element: Element): number => {
  let value = sessionNumbers.get(element);

  if (value === undefined) {
    value = nextSessionNumber;
    nextSessionNumber += 1;
    sessionNumbers.set(element, value);
  }

  return value;
};

export const getSessionKey = (element: Element): string => `o${getSessionNumber(element)}`;

const isMarkedAs = (element: Element, attribute: string): boolean => element.getAttribute(attribute) === 'true';

/** Child elements by walking siblings: linear everywhere (a live `children` collection is not in jsdom) */
export const childElements = (parent: Element): Element[] => {
  const result: Element[] = [];

  for (let child = parent.firstElementChild; child; child = child.nextElementSibling) result.push(child);

  return result;
};

/** The element the editor selects for a direct child of a layer, or null when the child is not artwork */
export const toArtwork = (child: Element): null | SVGElement => {
  const tag = child.tagName.toLowerCase();

  if (!ARTWORK_TAGS.has(tag)) return null;

  if (isMarkedAs(child, 'data-tempgroup') || isMarkedAs(child, 'data-imageborder') || is3dProjection(child)) {
    return null;
  }

  // the editor selects the only child of a link wrapper (SelectionManager.addToSelection)
  if (tag === 'a' && child.childNodes.length === 1 && child.firstElementChild) {
    return toArtwork(child.firstElementChild);
  }

  return child as SVGElement;
};

const collapse = (text: null | string | undefined): string => (text ?? '').replace(/\s+/g, ' ').trim();

const getDirectTitle = (element: Element): string => {
  for (let child = element.firstElementChild; child; child = child.nextElementSibling) {
    if (child.tagName.toLowerCase() === 'title') return collapse(child.textContent);
  }

  return '';
};

const getText = (element: Element, nodeType: string): string => {
  if (nodeType === 'text_path') {
    const textPath = element.querySelector('textPath');

    return collapse(textPath?.textContent ?? element.querySelector('text')?.textContent);
  }

  if (element.tagName.toLowerCase() !== 'text') return '';

  // lines from the tspans; an older import may hold its text directly
  return collapse(getTextContent(element as SVGTextElement) || element.textContent);
};

const glyphByNodeType: Record<string, GlyphKind> = {
  a: 'group',
  circle: 'ellipse',
  dxf: 'imported',
  ellipse: 'ellipse',
  fit_text: 'textBox',
  g: 'group',
  image: 'image',
  line: 'line',
  params_label: 'text',
  pass_through_object: 'passThrough',
  path: 'path',
  polygon: 'polygon',
  polyline: 'path',
  rect: 'rect',
  svg: 'imported',
  text: 'text',
  text_path: 'textPath',
  use: 'imported',
};

/** Legacy and imported tags outside the editor's type dictionary read as their nearest editor type */
const typeAlias: Record<string, keyof TagNames> = { a: 'g', circle: 'ellipse', polyline: 'path' };

const getTypeLabel = (nodeType: string, tagNames: TagNames): string => {
  const key = (typeAlias[nodeType] ?? nodeType) as keyof TagNames;

  return tagNames[key] ?? nodeType;
};

const countMembers = (group: Element): number => {
  let count = 0;

  for (let child = group.firstElementChild; child; child = child.nextElementSibling) {
    if (toArtwork(child)) count += 1;
  }

  return count;
};

// A group can contain artwork overriding inherited visibility. Only hidden
// groups need this walk. A display:none subtree cannot opt back in.
function hasVisibleMember(group: Element, inherited: boolean): boolean {
  for (let child = group.firstElementChild; child; child = child.nextElementSibling) {
    if (!ARTWORK_TAGS.has(child.localName)) continue;

    const { style } = child as SVGElement;

    if ((style.display || child.getAttribute('display')) === 'none') continue;

    const visibility = style.visibility || child.getAttribute('visibility');
    const visible = !visibility || visibility === 'inherit' ? inherited : visibility === 'visible';

    if (child.localName === 'g' || child.localName === 'a') {
      if (hasVisibleMember(child, visible)) return true;
    } else if (visible) {
      return true;
    }
  }

  return false;
}

export const hiddenInList = (element: Element): boolean => {
  const style = (element as SVGElement).style;

  if ((style.display || element.getAttribute('display')) === 'none') return true;

  const visibility = style.visibility || element.getAttribute('visibility');

  if (visibility !== 'hidden' && visibility !== 'collapse') return false;

  return !element.matches('g:not(.layer), a') || !hasVisibleMember(element, false);
};

export const readEntry = (element: SVGElement, layerKey: string, tagNames: TagNames): ObjectEntry => {
  const { nodeType } = getDerivedData(element);
  const typeLabel = getTypeLabel(nodeType, tagNames);
  const name = element.getAttribute('data-object-name')?.trim() || null;
  const title = getDirectTitle(element);
  const text = getText(element, nodeType);
  const id = element.getAttribute('id') || null;
  const glyph = glyphByNodeType[nodeType] ?? 'path';

  return {
    element,
    glyph,
    id,
    isHidden: hiddenInList(element),
    key: getSessionKey(element),
    label: name || (title || text || typeLabel).slice(0, TEXT_LIMIT),
    layerKey,
    memberCount: glyph === 'group' && nodeType === 'g' ? countMembers(element) : null,
    name,
    searchText: [name, title, text, typeLabel, id].filter(Boolean).join('\n').toLowerCase(),
    suffix: null,
    typeLabel,
  };
};

interface Link {
  element: Element;
  next: Link | null;
  prev: Link | null;
}

/**
 * A layer's direct children in paint order, with the members a 2D multi-selection took into its
 * temporary group put back where `ungroupTempGroup` will restore them: walked last to first, each
 * goes before its recorded next sibling, or at the end. Only reads; nothing is moved.
 */
export const orderLayerChildren = (group: Element, members: Element[]): Element[] => {
  const children = childElements(group);

  if (members.length === 0) return children;

  let head: Link | null = null;
  let tail: Link | null = null;
  const byId = new Map<string, Link>();
  const remember = (link: Link) => {
    const { id } = link.element;

    if (id && !byId.has(id)) byId.set(id, link);
  };
  const append = (link: Link) => {
    link.prev = tail;

    if (tail) tail.next = link;
    else head = link;

    tail = link;
  };

  children.forEach((element) => {
    const link: Link = { element, next: null, prev: null };

    append(link);
    remember(link);
  });

  for (let i = members.length - 1; i >= 0; i -= 1) {
    const element = members[i];
    const link: Link = { element, next: null, prev: null };
    const anchorId = element.getAttribute('data-next-sibling');
    const anchor = anchorId ? byId.get(anchorId) : undefined;

    if (anchor) {
      link.prev = anchor.prev;
      link.next = anchor;

      if (anchor.prev) anchor.prev.next = link;
      else head = link;

      anchor.prev = link;
    } else {
      append(link);
    }

    remember(link);
  }

  const ordered: Element[] = [];

  for (let link: Link | null = head; link; link = link.next) ordered.push(link.element);

  return ordered;
};

/** Members of every temporary selection group under the drawing root, in their group order */
export const getTempGroupMembers = (root: Element | null): Element[] => {
  if (!root) return [];

  return childElements(root)
    .filter((child) => isMarkedAs(child, 'data-tempgroup'))
    .flatMap((group) => childElements(group))
    .filter((child) => !isMarkedAs(child, 'data-imageborder') && child.tagName.toLowerCase() !== 'title');
};

const sessionLayerKeys = new WeakMap<Element, string>();
let nextLayerNumber = 1;

const getLayerKey = (group: Element): string => {
  let key = sessionLayerKeys.get(group);

  if (!key) {
    key = `l${nextLayerNumber}`;
    nextLayerNumber += 1;
    sessionLayerKeys.set(group, key);
  }

  return key;
};

/** Equal labels within one layer get a short suffix from the SVG ID, or a session number without one */
const disambiguate = (objects: ObjectEntry[]): void => {
  const byLabel = new Map<string, ObjectEntry[]>();

  objects.forEach((entry) => {
    const same = byLabel.get(entry.label);

    if (same) same.push(entry);
    else byLabel.set(entry.label, [entry]);
  });

  byLabel.forEach((same) => {
    if (same.length < 2) return;

    const idCounts = new Map<string, number>();

    same.forEach(({ id }) => {
      if (id) idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
    });

    // Reserve real IDs first. A short editor ID or a session number can collide with an imported ID.
    const taken = new Set<string>();

    for (const entry of same) {
      if (!entry.id || idCounts.get(entry.id) !== 1) continue;

      const number = entry.id.match(/^svg_(\d+)$/)?.[1];

      entry.suffix = '#' + (number && !idCounts.has(number) ? number : entry.id);
      taken.add(entry.suffix);
    }

    for (const entry of same) {
      if (entry.suffix) continue;

      let number = getSessionNumber(entry.element);

      while (taken.has('#' + number)) number++;

      entry.suffix = '#' + number;
      taken.add(entry.suffix);
    }
  });
};

/**
 * Rows read in an earlier build of the same open list, reused for every element no mutation touched
 * since. Created when the list opens (edits made while it was closed are read afresh).
 */
export interface ProjectionCache {
  /** Top-level artwork (or anything inside a layer) a mutation touched since the last build */
  dirty: Set<Element>;
  entries: WeakMap<Element, ObjectEntry>;
  tagNames: null | TagNames;
}

export const createProjectionCache = (): ProjectionCache => ({
  dirty: new Set(),
  entries: new WeakMap(),
  tagNames: null,
});

const isContainer = (element: Element, root: Element | null): boolean =>
  element === root || element.classList.contains('layer') || isMarkedAs(element, 'data-tempgroup');

/** Note which rows a batch of mutations can have changed: the top-level element each one happened in */
export const markDirty = (cache: ProjectionCache, records: MutationRecord[], root: Element | null): void => {
  records.forEach(({ target }) => {
    let node: Element | null = target instanceof Element ? target : target.parentElement;

    while (node?.parentElement && !isContainer(node.parentElement, root)) node = node.parentElement;

    if (!node) return;

    cache.dirty.add(node);

    if (node.tagName.toLowerCase() === 'a' && node.firstElementChild) cache.dirty.add(node.firstElementChild);
  });
};

export interface BuildProjectionOptions {
  cache?: ProjectionCache;
  /** The layer a temporary member without a usable original layer returns to (the current layer) */
  currentLayerName: null | string;
  /** The drawing root holding the layers and any temporary selection group */
  root: Element | null;
  tagNames: TagNames;
}

/**
 * Read the layers and their direct artwork into the list's model, frontmost first. Pure reading: no
 * bounding boxes, thumbnails, IDs or selection changes.
 */
export const buildProjection = (
  layers: ScopedLayer[],
  { cache, currentLayerName, root, tagNames }: BuildProjectionOptions,
): Projection => {
  if (cache && cache.tagNames !== tagNames) {
    // another language: every type label changes
    cache.entries = new WeakMap();
    cache.tagNames = tagNames;
  }

  const byElement = new Map<Element, ObjectEntry>();
  const byKey = new Map<string, ObjectEntry>();
  const layerByKey = new Map<string, LayerEntry>();
  const names = new Set(layers.map(({ name }) => name));
  const members = getTempGroupMembers(root);
  const membersByLayer = new Map<string, Element[]>();

  members.forEach((member) => {
    const original = member.getAttribute('data-original-layer');
    const owner = original && names.has(original) ? original : currentLayerName;

    if (!owner) return;

    const list = membersByLayer.get(owner);

    if (list) list.push(member);
    else membersByLayer.set(owner, [member]);
  });

  let total = 0;
  const entries: LayerEntry[] = [];

  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const { group, name } = layers[i];
    const key = getLayerKey(group);
    const ordered = orderLayerChildren(group, membersByLayer.get(name) ?? []);
    const objects: ObjectEntry[] = [];

    for (let j = ordered.length - 1; j >= 0; j -= 1) {
      // cached by the layer's direct child, so an untouched child skips even the artwork test
      const node = ordered[j];
      const cached = cache?.entries.get(node);
      const isClean = cached && cached.layerKey === key && !cache!.dirty.has(node) && !cache!.dirty.has(cached.element);
      const element = isClean ? cached.element : toArtwork(node);

      if (!element || byElement.has(element)) continue;

      const entry = isClean ? { ...cached, suffix: null } : readEntry(element, key, tagNames);

      // A single-child link is selected through its child, but the wrapper still controls display.
      if (!isClean && node !== element && hiddenInList(node)) entry.isHidden = true;

      cache?.entries.set(node, entry);

      objects.push(entry);
      byElement.set(element, entry);
      byKey.set(entry.key, entry);
    }

    disambiguate(objects);
    total += objects.length;

    const layer: LayerEntry = {
      color: group.getAttribute('data-color') || '#333333',
      displayName: toDisplayLayerName(name),
      group,
      isFullColor: group.getAttribute('data-fullcolor') === '1',
      isHidden: hiddenInList(group),
      isLocked: group.getAttribute('data-lock') === 'true',
      key,
      name,
      objects,
    };

    entries.push(layer);
    layerByKey.set(key, layer);
  }

  cache?.dirty.clear();

  return { byElement, byKey, layerByKey, layers: entries, total };
};

export const emptyProjection: Projection = {
  byElement: new Map(),
  byKey: new Map(),
  layerByKey: new Map(),
  layers: [],
  total: 0,
};
