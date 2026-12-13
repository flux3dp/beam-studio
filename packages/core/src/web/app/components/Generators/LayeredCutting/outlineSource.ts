import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

import { elementMatrix, shapePath } from '@core/app/svgedit/dashes/geometry';

import { makeOutline } from './outline';

const supported = new Set(['circle', 'ellipse', 'path', 'polygon', 'polyline', 'rect']);
const containers = new Set(['g', 'svg']);

export const maxFileSize = 2 * 1024 * 1024;

function visible(el: Element) {
  const style = (el as SVGElement).style;

  return (
    el.getAttribute('display') !== 'none' &&
    el.getAttribute('visibility') !== 'hidden' &&
    style?.display !== 'none' &&
    style?.visibility !== 'hidden'
  );
}

export function outlineFromElement(root: Element, parent = new paper.Matrix()) {
  let paths = '';
  let nodes = 0;
  // Never attach foreign markup, resolve references or copy attributes to a preview.
  const visit = (node: Element, matrix: paper.Matrix, depth: number) => {
    if (++nodes > 4096 || depth > 64) throw new Error('complex');

    if (!visible(node)) return;

    const transform = elementMatrix(node, matrix);

    if (containers.has(node.localName)) {
      for (const child of Array.from(node.children)) visit(child, transform, depth + 1);
    } else if (supported.has(node.localName)) {
      const d = shapePath(node);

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
  isVisible: () => boolean;
}

// List leaf objects so a shape within a group can be picked without ungrouping it.
// Defer contour checks until the page of thumbnails is visible.
export function canvasObjects(layers: CanvasLayer[], selection: Element[]) {
  const rows: Array<{ layer: string; name: string; read: () => ReturnType<typeof makeOutline>; selected: boolean }> =
    [];
  const chosen = new Set(selection);

  for (const layer of layers) {
    if (!layer.isVisible()) continue;

    const label = layer.getDisplayName();
    const visit = (node: Element, parent: paper.Matrix, ancestorSelected: boolean) => {
      if (!visible(node)) return;

      const selected = ancestorSelected || chosen.has(node);

      if (containers.has(node.localName)) {
        const matrix = elementMatrix(node, parent);

        for (const child of Array.from(node.children)) visit(child, matrix, selected);
      } else if (supported.has(node.localName)) {
        const name = node.getAttribute('data-name') || node.getAttribute('aria-label') || node.id || node.localName;

        rows.push({ layer: label, name, read: () => outlineFromElement(node, parent), selected });
      }
    };

    visit(layer.getGroup(), new paper.Matrix(), false);
  }

  return rows.sort((a, b) => Number(b.selected) - Number(a.selected));
}
