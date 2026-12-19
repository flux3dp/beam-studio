import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

import { elementMatrix, shapePath } from '@core/app/svgedit/dashes/geometry';
import { importViewport } from '@core/helpers/svg-preprocessing/importViewport';

import { makeOutline } from './outline';

const supported = new Set(['circle', 'ellipse', 'path', 'polygon', 'polyline', 'rect']);
const containers = new Set(['g', 'svg']);

export const maxFileSize = 2 * 1024 * 1024;

function displayed(el: Element) {
  const style = (el as SVGElement).style;

  return (
    !(Number.parseFloat(style?.opacity || el.getAttribute('opacity') || '1') <= 0) &&
    (style?.display || el.getAttribute('display')) !== 'none'
  );
}

function isHidden(node: Element, inherited = false) {
  const visibility = (node as SVGElement).style?.visibility || node.getAttribute('visibility');

  if (visibility === 'visible') return false;

  return visibility === 'hidden' || visibility === 'collapse' || inherited;
}

function visible(node: Element) {
  return displayed(node) && !isHidden(node);
}

// Interpret px as user units for basic shapes without changing live artwork or shared dash geometry.
function outlinePath(node: Element) {
  if (!['circle', 'ellipse', 'rect'].includes(node.localName)) return shapePath(node);

  let shape = node;

  for (const key of ['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry']) {
    const value = node.getAttribute(key)?.trim();

    if (!value || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?px$/i.test(value)) continue;

    if (shape === node) shape = node.cloneNode(false) as Element;

    shape.setAttribute(key, value.slice(0, -2));
  }

  return shapePath(shape);
}

export function outlineFromElement(root: Element, parent = new paper.Matrix()) {
  let paths = '';
  let nodes = 0;
  // Only follow fragment references within a standalone parsed SVG. Never
  // attach foreign markup, fetch external files or traverse the live editor.
  const source = root.localName === 'svg' && root.ownerDocument.documentElement === root ? root.ownerDocument : null;
  const visit = (node: Element, matrix: paper.Matrix, depth: number, inherited = false) => {
    if (++nodes > 4096 || depth > 64) throw new Error('complex');

    if (!displayed(node)) return;

    const hidden = isHidden(node, inherited);
    const style = (node as SVGElement).style;

    if (hidden && supported.has(node.localName)) return;

    // A detached document has no rendered viewport or clip geometry. Do not
    // silently substitute a different contour when a visible shape depends on it.
    if (source) {
      const clip = style?.clipPath || node.getAttribute('clip-path');

      if ((clip && clip !== 'none') || (style?.transform && style.transform !== 'none')) throw new Error('appearance');

      if (
        supported.has(node.localName) &&
        ['x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry'].some((key) =>
          (style?.getPropertyValue(key) || node.getAttribute(key))?.includes('%'),
        )
      ) {
        throw new Error('viewport');
      }
    }

    const transform = elementMatrix(node, matrix);

    if (source && node.localName === 'use') {
      const href = node.getAttribute('href') ?? node.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      const target = href?.startsWith('#') && source.getElementById(href.slice(1));

      if (!target) return;

      const x = Number.parseFloat(node.getAttribute('x') || '0');
      const y = Number.parseFloat(node.getAttribute('y') || '0');

      transform.translate(new paper.Point(x, y));
      visit(target, transform, depth + 1, hidden);
    } else if (source && node.localName === 'switch') {
      // This importer has no extension/language negotiation. Only use an
      // unconditional fallback after branches requiring unsupported extensions.
      for (const child of Array.from(node.children)) {
        if (child.hasAttribute('requiredExtensions')) continue;

        if (child.hasAttribute('systemLanguage') || child.hasAttribute('requiredFeatures')) throw new Error('switch');

        visit(child, transform, depth + 1, hidden);
        break;
      }
    } else if (containers.has(node.localName)) {
      const aspect = node.getAttribute('preserveAspectRatio')?.trim();
      const stretch = aspect?.startsWith('none');

      if (node.localName === 'svg' && (stretch || node !== root)) {
        const { height, view, width } = importViewport(node);

        if (view) {
          if (!(width > 0 && height > 0)) throw new Error('viewport');

          if (stretch) {
            transform.scale(width / view[2], height / view[3]);
          } else {
            if (
              aspect?.endsWith('slice') ||
              node.getAttribute('width')?.includes('%') ||
              node.getAttribute('height')?.includes('%')
            ) {
              throw new Error('viewport');
            }

            transform.scale(Math.min(width / view[2], height / view[3]));
          }

          transform.translate(new paper.Point(-view[0], -view[1]));
        }
      }

      for (const child of Array.from(node.children)) visit(child, transform, depth + 1, hidden);
    } else if (supported.has(node.localName)) {
      const d = outlinePath(node);

      if (!d) return;

      if (paths.length + d.length > 256000) throw new Error('complex');

      const { a, b, c, d: scaleY, tx, ty } = transform;

      paths += new SVG(d).toAbs().normalizeHVZ(false).matrix(a, b, c, scaleY, tx, ty).encode();
    }
  };

  try {
    visit(root, parent, 0);

    return makeOutline(paths);
  } catch {
    return null;
  }
}

export function outlineFromSvg(text: string) {
  if (!text || text.length > maxFileSize || /<!DOCTYPE|<!ENTITY/i.test(text)) return null;

  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;

  if (root.localName !== 'svg' || doc.querySelector('parsererror')) return null;

  return outlineFromElement(root);
}

interface CanvasLayer {
  getDisplayName: () => string;
  getGroup: () => SVGGElement;
  getName: () => string;
  isVisible: () => boolean;
}

// List leaf objects so a shape within a group can be picked without ungrouping it.
// Defer contour checks until the page of thumbnails is visible.
export function canvasObjects(layers: CanvasLayer[], selection: Element[]) {
  const rows: Array<{ layer: string; name: string; read: () => ReturnType<typeof makeOutline>; selected: boolean }> =
    [];
  const chosen = new Set(selection);
  const visibleLayers = new Map<string, string>();
  const visit = (node: Element, parent: paper.Matrix, ancestorSelected: boolean, label: string) => {
    if (!visible(node) || node.getAttribute('data-imageborder') === 'true') return;

    const selected = ancestorSelected || chosen.has(node);

    if (containers.has(node.localName)) {
      const matrix = elementMatrix(node, parent);

      for (const child of Array.from(node.children)) visit(child, matrix, selected, label);
    } else if (supported.has(node.localName)) {
      const name =
        node.getAttribute('data-object-name') ||
        node.getAttribute('data-name') ||
        node.getAttribute('aria-label') ||
        node.id ||
        node.localName;

      rows.push({ layer: label, name, read: () => outlineFromElement(node, parent), selected });
    }
  };

  for (const layer of layers) {
    if (!layer.isVisible() || !visible(layer.getGroup())) continue;

    const label = layer.getDisplayName();

    visibleLayers.set(layer.getName(), label);
    visit(layer.getGroup(), new paper.Matrix(), false, label);
  }

  // Multi-selection moves artwork out of its layer. Use its live transform without ungrouping it.
  for (const group of selection) {
    if (group.getAttribute('data-tempgroup') !== 'true' || !visible(group)) continue;

    const matrix = elementMatrix(group, new paper.Matrix());

    for (const child of Array.from(group.children)) {
      const label = visibleLayers.get(child.getAttribute('data-original-layer') ?? '');

      if (label !== undefined) visit(child, matrix, true, label);
    }
  }

  return rows.sort((a, b) => Number(b.selected) - Number(a.selected));
}
