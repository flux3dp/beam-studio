import NS from '@core/app/constants/namespaces';

const SERIF = 'http://www.serif.com/';
const artboard = /^artboard(?:[ _-]*\d+)?$/i;
const isGroup = (node: Element) => node.namespaceURI === NS.SVG && node.localName === 'g';
const serifName = (group: Element) => group.getAttributeNS(SERIF, 'id')?.trim();
const layerChildren = (node: Element) =>
  Array.from(node.children).filter((child) => !['desc', 'metadata', 'title'].includes(child.localName));
const isLayer = (group: Element) => group.getAttributeNS(NS.INKSCAPE, 'groupmode') === 'layer';

// Both dividers stop at the first named group. A board containing only named layers
// can relinquish its ID in the temporary upload, provided no rendering depends on it.
const exposeLayers = (group: Element, references: Set<string>, css: string): boolean => {
  const name = serifName(group);
  const board = artboard.test(group.id) || artboard.test(name ?? '');
  const anonymous = !group.id && !name;

  if ((!board && name) || (anonymous && !group.hasAttribute('transform'))) return false;

  if (
    references.has(group.id) ||
    (group.id && (css.includes('#' + group.id) || /\\|\[\s*id\b/i.test(css))) ||
    Array.from(group.attributes).some(
      (attr) =>
        attr.namespaceURI !== NS.XMLNS &&
        !['id', 'transform'].includes(attr.name) &&
        !(attr.namespaceURI === SERIF && attr.localName === 'id'),
    )
  ) {
    return false;
  }

  // A single anonymous group may carry part of the board's transform.
  const ancestors = [group];
  let children = layerChildren(group);

  while (
    children.length === 1 &&
    isGroup(children[0]) &&
    Array.from(children[0].attributes).every((a) => a.name === 'transform')
  ) {
    ancestors.push(children[0]);
    children = layerChildren(children[0]);
  }

  const transform = ancestors
    .map((g) => g.getAttribute('transform'))
    .filter(Boolean)
    .join(' ');

  if (
    (anonymous ? !children.some((child) => serifName(child) || artboard.test(child.id)) : children.length < 2) ||
    (transform && /transform/i.test(css)) ||
    children.some(
      (child) =>
        !isGroup(child) ||
        !(serifName(child) || isLayer(child) || ((board || anonymous) && child.id)) ||
        (transform && (references.has(child.id) || /transform/i.test(child.getAttribute('style') ?? ''))),
    )
  ) {
    return false;
  }

  if (transform) {
    for (const child of children) {
      child.setAttribute('transform', [transform, child.getAttribute('transform')].filter(Boolean).join(' '));
    }

    for (const ancestor of ancestors) ancestor.removeAttribute('transform');
  }

  group.removeAttribute('id');

  return true;
};

/** Mutates only the detached source-layer input, after the ordinary SVG has been saved. */
export const prepareAffinityLayers = (doc: Document, detected: boolean): boolean => {
  const root = doc.documentElement;

  if (!detected && !Array.from(root.attributes).some((a) => a.namespaceURI === NS.XMLNS && a.value === SERIF)) {
    return false;
  }

  // A declaration without metadata is enough for the narrow Artboard case. If the
  // detector found conflicting exporter markers, do not reinterpret their labels.
  if (!detected && Array.from(root.querySelectorAll('g')).some(serifName)) return false;

  const references = new Set<string>();

  for (const node of root.querySelectorAll('[*|href]')) {
    for (const href of [node.getAttribute('href'), node.getAttributeNS(NS.XLINK, 'href')]) {
      const link = href?.trim();

      if (link?.startsWith('#')) references.add(link.slice(1));
    }
  }

  const css = Array.from(root.querySelectorAll('style'), (style) => style.textContent ?? '').join('\n');
  const pending = Array.from(root.children).reverse();
  const labels = new Map<Element, string>();
  const used = new Set([
    root.id,
    'bitmap',
    'bitmap_offset',
    'bitmapOffset',
    'constructor',
    '__proto__',
    'prototype',
    'nolayer',
  ]);
  let changed = false;

  while (pending.length) {
    const group = pending.pop()!;

    // No traversal into definitions, nested documents or the contents of an existing layer.
    if (!isGroup(group)) continue;

    if (isLayer(group)) {
      used.add(group.getAttributeNS(NS.INKSCAPE, 'label') ?? group.id);
      continue;
    }

    const name = serifName(group);

    if (group.getAttribute('display') === 'none' || (group as SVGElement).style.display === 'none') {
      used.add(group.id);
      continue;
    }

    if (exposeLayers(group, references, css)) {
      changed = true;
    } else if (name) {
      labels.set(group, name);
      continue;
    } else if (group.id || Array.from(group.attributes).some((a) => a.namespaceURI !== NS.XMLNS)) {
      // Do not separate a newly named child from an ancestor's effects or transform.
      used.add(group.id);
      continue;
    }

    for (let i = group.children.length - 1; i >= 0; i--) pending.push(group.children[i]);
  }

  const next = new Map<string, number>();

  for (const [group, name] of labels) {
    let label = name;
    let suffix = next.get(name) ?? 2;

    while (used.has(label)) label = `${name}_${suffix++}`;

    next.set(name, suffix);
    used.add(label);
    group.setAttributeNS(NS.INKSCAPE, 'inkscape:groupmode', 'layer');
    group.setAttributeNS(NS.INKSCAPE, 'inkscape:label', label);
    changed = true;
  }

  return changed;
};
