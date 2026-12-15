import paper from 'paper';

import { isLaserOutputLayer } from '@core/app/svgedit/commonLine/eligibility';
import { readEdges } from '@core/app/svgedit/commonLine/geometry';
import { paintOf } from '@core/app/svgedit/commonLine/jobScene';
import { elementMatrix, shapePath } from '@core/app/svgedit/dashes/geometry';

import { hasPreviewPower, isPrintLayer } from './previewLayer';

export interface OutlineGroup {
  key: string;
  layer: Element;
  members: SVGElement[];
}

// One continuous, closed boundary with unique vertices. Rotating to its least
// vertex, then comparing the two directions, keeps work linear in path length.
function outlineKey(d: string, matrix: paper.Matrix): null | string {
  if ((d.match(/m/gi) ?? []).length !== 1 || /z\s*\S/i.test(d)) return null;

  const edges = readEdges(d);

  if (edges.length < 3) return null;

  const first = edges[0].start;
  const last = edges[edges.length - 1].end;

  if (first.x !== last.x || first.y !== last.y) return null;

  const points: string[] = [];
  let least = 0;

  for (const { end, start } of edges) {
    if (end.x === start.x && end.y === start.y) continue;

    const { x, y } = matrix.transform(new paper.Point(start.x, start.y));

    if (!Number.isFinite(x + y)) return null;

    const vertex = `${x},${y}`;

    if (points.length && vertex < points[least]) least = points.length;

    points.push(vertex);
  }

  if (points.length < 3 || new Set(points).size !== points.length) return null;

  const ordered = [...points.slice(least), ...points.slice(0, least)];
  const forward = ordered.join(';');
  const reverse = [ordered[0], ...ordered.slice(1).reverse()].join(';');

  return forward < reverse ? forward : reverse;
}

export const findCoincidentOutlines = (root: Element, canvasSelector: string): OutlineGroup[] => {
  const groups: OutlineGroup[] = [];
  let nodes = 10000;
  let bytes = 1024 * 1024;

  for (const layer of root.querySelectorAll(`g.layer${canvasSelector}`)) {
    if (
      layer.parentElement !== root ||
      !isLaserOutputLayer(layer) ||
      !hasPreviewPower(layer) ||
      isPrintLayer(layer) ||
      layer.matches(
        '.lock,[data-common-line="1"], [data-common-line="true"], [data-lock="true"], [data-lock="1"], [transform]',
      )
    ) {
      continue;
    }

    const inherited = paintOf(layer, { fill: 'black', stroke: 'none' });

    if (!inherited) continue;

    const found = new Map<string, OutlineGroup>();

    for (let node = layer.firstElementChild; node; node = node.nextElementSibling) {
      if (--nodes < 0) return [];

      if (
        !(node instanceof SVGElement) ||
        !node.matches('path,rect,polygon,polyline') ||
        node.matches(
          '[data-lock="true"],[data-lock="1"],.lock,[data-group-ids],[data-text-guide],[data-tabs],[data-pnc-hidden],[data-stl],[data-clipRect],[data-bitmap-instance]',
        ) ||
        Number(node.getAttribute('rx')) ||
        Number(node.getAttribute('ry'))
      ) {
        continue;
      }

      const paint = paintOf(node, inherited);

      if (
        !paint ||
        paint.fill !== 'none' ||
        !/^(?:#[\da-f]{3}|#[\da-f]{6}|black|red|blue|rgb\(.+\))$/i.test(paint.stroke)
      ) {
        continue;
      }

      if (node.hasAttribute('transform') && !(node as SVGGraphicsElement).transform?.baseVal.numberOfItems) continue;

      const d = shapePath(node);

      bytes -= d.length;

      if (bytes < 0) return [];

      if (d.length > 32768) continue;

      const matrix = elementMatrix(node, new paper.Matrix());

      if (!matrix.isInvertible()) continue;

      const key = outlineKey(d, matrix);

      if (!key) continue;

      const group = found.get(key);

      if (group) {
        group.members.push(node);

        if (group.members.length === 2) groups.push(group);
      } else {
        found.set(key, { key, layer, members: [node] });
      }
    }
  }

  return groups;
};
