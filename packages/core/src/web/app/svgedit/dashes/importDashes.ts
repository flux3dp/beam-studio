import paper from 'paper';

import { elementMatrix, initialDash, readPaths, shapePath, walkIntervals } from './geometry';
import { cuttingPattern, dashArray, dashOffset, dashShapes, readPattern } from './pattern';

// FluxSVG's divide and divide_by_layer render with a 72 dpi user space, and additionally
// multiply every dash and its offset by 254/72. The returned path still carries its CTM.
const dividerScale = 254 / 72;
const format = (n: number) => String(Number(n.toFixed(6)));

/** Cairo resolves classes, cascade, inherited strokes, percentages and absolute units during division.
 * Normalize the returned presentation attributes before prepareSvg absorbs path transforms. */
export function normalizeDividedDashes(root: Element): void {
  for (const elem of root.querySelectorAll<SVGElement>(dashShapes)) {
    const inline = elem.style;

    for (const attr of [dashArray, dashOffset]) {
      const value = inline.getPropertyValue(attr);

      if (value) {
        elem.setAttribute(attr, value);
        inline.removeProperty(attr);
      }
    }

    const pattern = readPattern(elem).map((v) => v / dividerScale);

    if (!pattern.length) continue;

    // By-layer division can return both a fill and a dashed stroke on one Cairo path.
    // Keep the fill behind the editable outline so switching Infill never erases either operation.
    const fill = inline.getPropertyValue('fill') || elem.getAttribute('fill');
    const opacity = inline.getPropertyValue('fill-opacity') || elem.getAttribute('fill-opacity') || '1';

    if (elem.tagName !== 'line' && fill && fill !== 'none' && Number(opacity) > 0) {
      const interior = elem.cloneNode(true) as SVGElement;

      interior.removeAttribute(dashArray);
      interior.removeAttribute(dashOffset);
      interior.style.removeProperty('stroke');
      interior.setAttribute('stroke', 'none');
      elem.before(interior);
      elem.removeAttribute('id');
      inline.removeProperty('fill');
      elem.setAttribute('fill', 'none');
    }

    const ancestors: Element[] = [];

    for (let node: Element | null = elem; node && node !== root; node = node.parentElement) ancestors.unshift(node);

    const matrix = ancestors.reduce((m, node) => elementMatrix(node, m), new paper.Matrix());
    const sx = Math.hypot(matrix.a, matrix.b);
    const sy = Math.hypot(matrix.c, matrix.d);
    const phase = Number(elem.getAttribute(dashOffset)) / dividerScale;

    if (Math.abs(sx - sy) < 1e-7 && Math.abs(matrix.a * matrix.c + matrix.b * matrix.d) < 1e-7) {
      const start = initialDash(cuttingPattern(pattern), phase);

      // SVG restarts the pattern at every moveto. When every contour ends
      // inside the initial gap there is no outline to insert or position.
      if (start && start.slot % 2 && !elem.closest('defs,clipPath,mask,pattern')) {
        const paths = readPaths(shapePath(elem)).children as paper.Path[];

        if (paths.length && paths.every((path) => path.length < start.left)) {
          elem.remove();
          continue;
        }
      }

      elem.setAttribute(dashArray, pattern.map((n) => format(n * sx)).join(' '));

      if (phase) elem.setAttribute(dashOffset, format(phase * sx));

      continue;
    }

    // Under unequal scales a repeating local pattern need not repeat in bed space (e.g. an
    // ellipse). Measure every interval. Compound subpaths can need different physical arrays.
    const paths = readPaths(shapePath(elem)).children as paper.Path[];

    for (const [index, local] of paths.entries()) {
      const bed = local.clone({ insert: false });

      bed.transform(matrix);

      const lengths: number[] = [];
      const metric = bed.curves;

      walkIntervals(local.curves, cuttingPattern(pattern), phase, (i, from, to, paint) => {
        const curve = metric[i];
        const length = curve.getOffsetAtTime(to) - curve.getOffsetAtTime(from);

        if (!length) return;

        if (!lengths.length || paint === (lengths.length % 2 === 0)) {
          if (!lengths.length && !paint) lengths.push(0);

          lengths.push(length);
        } else {
          lengths[lengths.length - 1] += length;
        }
      });

      if (!lengths.length || (lengths.length === 2 && lengths[0] === 0)) continue;

      const path = elem.ownerDocument.createElementNS(elem.namespaceURI, 'path');

      for (const attr of Array.from(elem.attributes)) path.setAttributeNS(attr.namespaceURI, attr.name, attr.value);

      if (index > 0) path.removeAttribute('id');

      // A leading gap is represented by advancing into a positive dash, never by a zero-length dot.
      if (lengths[0] === 0) {
        lengths[0] = 1;
        path.setAttribute(dashOffset, '1');
      } else {
        path.removeAttribute(dashOffset);
      }

      if (lengths.length % 2) lengths.push(0);

      path.setAttribute('d', local.pathData);
      path.setAttribute(dashArray, lengths.map(format).join(' '));
      elem.before(path);
    }

    elem.remove();
  }
}
