import { CanvasElements } from '@core/app/constants/canvasElements';
import NS from '@core/app/constants/namespaces';
import { getReferencedIds } from '@core/app/svgedit/symbolDef/utils/references';
import getMainColorOfElement from '@core/helpers/color/getMainColorOfElement';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import units from '@core/helpers/units';
import type { IBatchCommand } from '@core/interfaces/IHistory';

import { parseViewBox } from './import/vectorImport/svgViewport';

const geometry = new Set<string>([...CanvasElements.basicPaths, 'circle', 'polyline', 'use']);
const definitions = new Set([
  'clipPath',
  'filter',
  'linearGradient',
  'mask',
  'pattern',
  'radialGradient',
  'style',
  'symbol',
]);

interface ColorRun {
  copies: Map<Element, Element>;
  group: SVGGElement;
  ids?: string[];
}

// The local divider emits paths under presentation groups (transforms, clips, masks).
// Keep consecutive paths with the same membership together *within each paint*. A loose
// path before and after a group needs two placements to preserve the original paint order.
function partitionColorGroups(root: SVGGElement, sourceGroups: WeakMap<Element, string[]>) {
  const runs = new Map<string, ColorRun[]>();

  // Only copy ancestors used by this run. Each original path moves exactly once.
  function copyParent(node: Element, copies: Map<Element, Element>): Element {
    const existing = copies.get(node);

    if (existing) return existing;

    const copy = node.cloneNode(false) as Element;

    copyParent(node.parentElement!, copies).appendChild(copy);
    copies.set(node, copy);

    return copy;
  }

  function visit(parent: Element) {
    for (const child of Array.from(parent.children)) {
      if (child.tagName === 'g') visit(child);

      if (!geometry.has(child.tagName)) continue;

      const color = getMainColorOfElement(child);
      const ids = sourceGroups.get(child);
      const parts = runs.get(color) ?? [];
      let run = parts.at(-1);

      if (!run || (run.ids !== ids && run.ids?.join(' ') !== ids?.join(' '))) {
        const group = document.createElementNS(NS.SVG, 'g');

        group.setAttribute('data-color', color);
        run = { copies: new Map([[root, group]]), group, ids };
        parts.push(run);
        runs.set(color, parts);
      }

      copyParent(parent, run.copies).appendChild(child);
    }
  }

  visit(root);

  return Array.from(runs.values()).flat();
}

// Each symbol gets a private copy of its definitions. Follow nested clip references
// without cloning every other group's definitions into every placement.
function definitionsForRuns(defs: Element[]) {
  // A stylesheet can apply to every run and reference paint servers by selector.
  if (defs.some((def) => def.tagName === 'style')) return () => defs;

  const byId = new Map(defs.map((def) => [def.id, def]));

  return (group: Element) => {
    if (!byId.size) return [];

    const needed: Element[] = [];
    const references = new Set(getReferencedIds(group));

    for (const id of references) {
      const def = byId.get(id);

      if (!def) continue;

      needed.push(def);
      getReferencedIds(def).forEach((ref) => references.add(ref));
    }

    return needed;
  };
}

const parseSvg = (
  batchCmd: IBatchCommand,
  svgElement: Element,
  type: string,
  sourceGroups?: WeakMap<Element, string[]>,
): {
  confirmedType: string;
  symbolGroups?: WeakMap<SVGSymbolElement, string[]>;
  symbols: SVGSymbolElement[];
} => {
  // The divider returns bare canvas units (and sometimes a pt suffix). Generated SVGs can
  // also carry real lengths, which use the same scale as the rest of the editor.
  const canvasLength = (key: 'height' | 'width') => {
    const raw = svgElement.getAttribute(key)?.trim();

    if (!raw || raw.endsWith('%')) return null;

    const suffix = raw.slice(-2).toLowerCase();
    const value = Number(raw.slice(0, -2));

    if (suffix === 'in') return units.convertUnit(value, 'pt', 'inch');

    if (suffix === 'mm' || suffix === 'cm' || suffix === 'pt' || suffix === 'px') {
      return units.convertUnit(value, 'pt', suffix);
    }

    return Number(raw);
  };
  const rootViewBox = parseViewBox(svgElement.getAttribute('viewBox'));
  const rootWidth = canvasLength('width');
  const rootHeight = canvasLength('height');
  const transformList: string[] = [];

  if (rootWidth && rootHeight && rootViewBox && Number.isFinite(rootWidth) && Number.isFinite(rootHeight)) {
    const [x, y, width, height] = rootViewBox;

    transformList.push(`scale(${rootWidth / width}, ${rootHeight / height})`);

    if (x || y) transformList.push(`translate(${-x}, ${-y})`);
  } else {
    transformList.push(`scale(${units.convertUnit(1, 'pt', 'px')})`);
  }

  const rootTransform = svgElement.getAttribute('transform');

  if (rootTransform) transformList.push(rootTransform);

  // Definitions belong to the symbol's defs, never to the artwork copied into each color layer.
  const defChildren: Element[] = [];
  const layerNodes: Element[] = [];

  for (const child of Array.from(svgElement.children)) {
    if (child.tagName === 'defs') {
      for (const def of Array.from(child.children)) defChildren.push(def);
    } else if (definitions.has(child.tagName)) {
      defChildren.push(child);
    } else if (!['desc', 'metadata', 'sodipodi:namedview', 'title'].includes(child.tagName)) {
      if (child.tagName !== 'g' || child.childElementCount) layerNodes.push(child);
    }
  }

  const makeSymbol = (contents: Element[], importType: string, defs = defChildren) => {
    const wrapper = document.createElementNS(NS.SVG, 'g');

    for (const elem of contents) wrapper.appendChild(elem);

    if (rootViewBox) wrapper.setAttribute('viewBox', rootViewBox.join(' '));

    wrapper.setAttribute('transform', transformList.join(' '));

    return SymbolMaker.makeSymbol(wrapper, [], batchCmd, defs, importType);
  };

  const symbolGroups = type === 'color' && sourceGroups ? new WeakMap<SVGSymbolElement, string[]>() : undefined;

  function parseSvgByColor() {
    const root = document.createElementNS(NS.SVG, 'g');
    const byId = new Map(Array.from(svgElement.querySelectorAll('[id]'), (node) => [node.id, node]));

    for (const layer of layerNodes) root.appendChild(layer);

    // Retain each instance's position, transform and presentation. A referenced sibling can be
    // filtered out of the current color, so give its definition a private copy in that case.
    const copied = new Map<string, string>();

    for (const use of root.querySelectorAll('use')) {
      const href = use.getAttributeNS(NS.XLINK, 'href');
      const target = href?.startsWith('#') && byId.get(href.slice(1));

      if (!target) {
        use.remove();
        continue;
      }

      for (const attr of ['fill', 'stroke']) {
        if (target.hasAttribute(attr)) use.setAttribute(attr, target.getAttribute(attr)!);
      }

      if (defChildren.includes(target)) continue;

      let id = copied.get(target.id);

      if (!id) {
        const copy = target.cloneNode(true) as Element;

        id = `beam-use-${copied.size}`;
        while (byId.has(id)) id += '-';

        copy.id = id;
        defChildren.push(copy);
        copied.set(target.id, id);
      }

      use.setAttributeNS(NS.XLINK, 'xlink:href', `#${id}`);
    }

    if (sourceGroups && symbolGroups) {
      const getDefs = definitionsForRuns(defChildren);

      return partitionColorGroups(root, sourceGroups).map(({ group, ids }) => {
        const symbol = makeSymbol([group], 'color', getDefs(group));

        if (symbol && ids) symbolGroups.set(symbol, ids);

        return symbol;
      });
    }

    // Flat divider output can be partitioned in order without cloning the entire
    // drawing for every color. Nested groups still need their per-color ancestry.
    const children = Array.from(root.children);

    if (children.every((child) => geometry.has(child.tagName))) {
      const groups = new Map<string, SVGGElement>();

      for (const child of children) {
        const color = getMainColorOfElement(child);
        let group = groups.get(color);

        if (!group) {
          group = document.createElementNS(NS.SVG, 'g');
          group.setAttribute('data-color', color);
          groups.set(color, group);
        }

        group.appendChild(child);
      }

      return Array.from(groups.values(), (group) => makeSymbol([group], 'color'));
    }

    const colors = new Set<string>();

    function visit(node: Element, filter?: string) {
      for (const child of Array.from(node.children)) {
        if (geometry.has(child.tagName)) {
          const color = getMainColorOfElement(child);

          if (filter === undefined) colors.add(color);
          else if (color !== filter) child.remove();
        } else if (child.tagName === 'g') {
          visit(child, filter);

          if (filter !== undefined && !child.childElementCount) child.remove();
        }
      }
    }

    visit(root);

    return Array.from(colors, (color) => {
      const group = root.cloneNode(true) as Element;

      visit(group, color);
      group.setAttribute('data-color', color);

      return makeSymbol([group], 'color');
    });
  }

  const isSymbol = (symbol: null | SVGSymbolElement): symbol is SVGSymbolElement => Boolean(symbol);

  if (type === 'color' || type === 'image-trace') {
    return { confirmedType: 'color', symbolGroups, symbols: parseSvgByColor().filter(isSymbol) };
  }

  if (type === 'layer' || type === 'nolayer') {
    if (!layerNodes.length) return { confirmedType: type, symbols: [] };

    if (type === 'layer' && layerNodes.length > 1) {
      const group = document.createElementNS(NS.SVG, 'g');

      for (const node of layerNodes) group.appendChild(node);

      return { confirmedType: type, symbols: [makeSymbol([group], type)].filter(isSymbol) };
    }

    return { confirmedType: type, symbols: [makeSymbol(layerNodes, type)].filter(isSymbol) };
  }

  return { confirmedType: 'unknown', symbols: [] };
};

export default parseSvg;
