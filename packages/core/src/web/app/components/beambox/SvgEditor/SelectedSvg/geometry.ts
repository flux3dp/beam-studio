import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';
import { elementMatrix, readPaths, shapePath } from '@core/app/svgedit/dashes/geometry';
import { renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';

const geometry: Record<string, string[]> = {
  circle: ['cx', 'cy', 'r'],
  ellipse: ['cx', 'cy', 'rx', 'ry'],
  line: ['x1', 'y1', 'x2', 'y2'],
  path: ['d'],
  polygon: ['points'],
  polyline: ['points'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
};

export function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Unsupported SVG selection');
}

// Rebuild geometry from a small allowlist. Never copy editor metadata, IDs, references or children.
function copyGeometry(source: SVGElement, css: CSSStyleDeclaration) {
  const copy = document.createElementNS(NS.SVG, source.localName);

  for (const key of geometry[source.localName]) {
    // SVG geometry properties participate in the CSS cascade. Keep the
    // effective value, never the rule, selector or original class.
    const resolved = css.getPropertyValue(key).trim();
    const raw = resolved || source.getAttribute(key)?.trim();

    if (raw == null || ((key === 'rx' || key === 'ry') && raw === 'auto')) continue;

    if (key === 'd') {
      const path = shapePath(source, css);

      check(path && path.length <= 250_000);
      copy.setAttribute(key, new SVG(path).encode());
    } else if (key === 'points') {
      const points = raw.split(/[\s,]+/).map(Number);

      check(points.length >= 4 && points.length % 2 === 0 && points.every(Number.isFinite));
      copy.setAttribute(key, points.join(' '));
    } else {
      const length = raw.replace(/px$/, '');

      check(/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(length) && Number.isFinite(Number(length)));

      if (['r', 'rx', 'ry'].includes(key)) check(Number(length) >= 0);

      copy.setAttribute(key, String(Number(length)));
    }
  }

  return copy;
}

const paint = (color: string) => {
  const value = color.trim().toLowerCase();

  check(!['currentcolor', 'inherit', 'initial', 'revert', 'unset'].includes(value));
  check(/^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|rgba?\([\d.,\s]+\)|[a-z]+)$/.test(value));

  if (/^#(?:[\da-f]{3}0|[\da-f]{6}00)$/.test(value) || /^rgba\(.*?,\s*0(?:\.0+)?\)$/.test(value)) return 'none';

  return value === 'transparent' ? 'none' : value;
};

function copyStyle(source: SVGElement, copy: SVGElement, scale: number, css: CSSStyleDeclaration) {
  const value = (key: string, fallback: string) => css.getPropertyValue(key) || source.getAttribute(key) || fallback;
  const fill = source.localName === 'line' ? 'none' : paint(value('fill', 'black'));
  // The workarea stylesheet paints all temporary group members blue with
  // !important. Their original layer has already been checked for inherited paint.
  const stroke = paint(
    source.parentElement?.hasAttribute('data-tempgroup')
      ? source.style.stroke || source.getAttribute('stroke') || 'none'
      : value('stroke', 'none'),
  );
  const cap = value('stroke-linecap', 'butt');
  const join = value('stroke-linejoin', 'miter');
  const miter = Number(value('stroke-miterlimit', '4'));
  const effect = value('vector-effect', 'none');
  let width = Number(value('stroke-width', '1').replace(/px$/, ''));

  check(['non-scaling-stroke', 'none'].includes(effect));

  // Beam displays hairlines as a fixed screen pixel. Freeze that CSS width at the
  // file's physical size so the preview and other applications scale it with the page.
  if (effect === 'non-scaling-stroke' && stroke !== 'none') {
    check(scale > 0);
    width *= (25.4 * 10) / 96 / scale;
  }

  check(Number.isFinite(width) && width >= 0 && Number.isFinite(miter) && miter >= 1);
  check(['butt', 'round', 'square'].includes(cap) && ['bevel', 'miter', 'round'].includes(join));
  for (const key of ['opacity', 'fill-opacity', 'stroke-opacity']) {
    const opacity = Number(value(key, '1'));

    check(opacity >= 0 && opacity <= 1);

    if (opacity !== 1) copy.setAttribute(key, String(opacity));
  }

  check(Number(value('opacity', '1')) > 0);

  if (stroke === 'none' || !Number(value('stroke-opacity', '1'))) width = 0;

  check(width > 0 || (fill !== 'none' && Number(value('fill-opacity', '1')) > 0));
  copy.setAttribute('fill', fill);

  if (value('fill-rule', 'nonzero') === 'evenodd') copy.setAttribute('fill-rule', 'evenodd');

  if (width > 0) {
    copy.setAttribute('stroke', stroke);
    copy.setAttribute('stroke-width', String(width));
    copy.setAttribute('stroke-linecap', cap);
    copy.setAttribute('stroke-linejoin', join);
    copy.setAttribute('stroke-miterlimit', String(miter));
  }

  return { cap, join, miter, width };
}

// Identify the same polygon even if one contour starts at another
// vertex or follows its edges backwards. Curves keep their original encoding.
function contourKey(commands: SVG['commands']) {
  const vertices: string[] = [];

  for (const cmd of commands) {
    if (cmd.type !== SVG.MOVE_TO && cmd.type !== SVG.LINE_TO) return { key: SVG.encode(commands), sign: 1 };

    vertices.push(cmd.x + ',' + cmd.y);
  }

  if (vertices.at(-1) === vertices[0]) vertices.pop();

  const first = vertices.reduce((best, vertex, i) => (vertex < vertices[best] ? i : best), 0);
  const rotated = vertices.slice(first).concat(vertices.slice(0, first));
  const forward = rotated.join(' ');
  const reverse = [rotated[0], ...rotated.slice(1).reverse()].join(' ');

  return forward <= reverse ? { key: forward, sign: 1 } : { key: reverse, sign: -1 };
}

// Test collinearity rather than signed area, which also vanishes for
// some self-intersecting but painted rings. A nonzero line can be stroked.
function hasExtent(commands: SVG['commands'], length: number, stroked: boolean) {
  const origin = commands[0];

  if (origin.type !== SVG.MOVE_TO) return true;

  let dx = 0;
  let dy = 0;

  const extendsContour = (px: number, py: number) => {
    const x = px - origin.x;
    const y = py - origin.y;

    if (x === 0 && y === 0) return false;

    if (stroked || x * dy !== y * dx) return true;

    if (!dx && !dy) {
      dx = x;
      dy = y;
    }

    return false;
  };

  for (let i = 1; i < length; i++) {
    const cmd = commands[i];

    // A Bezier lies on the line if its endpoints and all controls do.
    if (cmd.type !== SVG.LINE_TO && cmd.type !== SVG.QUAD_TO && cmd.type !== SVG.CURVE_TO) return true;

    if (cmd.type !== SVG.LINE_TO && extendsContour(cmd.x1, cmd.y1)) return true;

    if (cmd.type === SVG.CURVE_TO && extendsContour(cmd.x2, cmd.y2)) return true;

    if (extendsContour(cmd.x, cmd.y)) return true;
  }

  return false;
}

// Measure only painted contours. Keep every original command in the exported SVG.
function paintedContours(data: SVG, cap: null | string, evenOdd: boolean, dots: paper.Point[]) {
  const strokes: SVG['commands'] = [];
  const fills = new Map<string, { commands: SVG['commands']; winding: number }>();
  let start = 0;

  for (let i = 1; i <= data.commands.length; i++) {
    if (i < data.commands.length && data.commands[i].type !== SVG.MOVE_TO) continue;

    const commands = data.commands.slice(start, i);

    start = i;

    const length = commands.length - Number(commands.at(-1)?.type === SVG.CLOSE_PATH);

    if (length < 2) continue;

    // Moves without segments have neither caps nor joins.
    if (cap) {
      if (!hasExtent(commands, length, true)) {
        if (cap === 'butt') continue;

        const move = commands[0];

        if (move.type === SVG.MOVE_TO) dots.push(new paper.Point(move.x, move.y));
      }

      strokes.push(...commands);
      continue;
    }

    if (!hasExtent(commands, length, false)) continue;

    const { key, sign } = contourKey(commands.slice(0, length));
    const previous = fills.get(key);
    const winding = (previous?.winding ?? 0) + sign;

    if (!winding || (evenOdd && previous)) fills.delete(key);
    else fills.set(key, { commands, winding });
  }

  const contours = cap ? strokes : Array.from(fills.values(), (entry) => entry.commands).flat();

  check(contours.length);

  return new SVG(contours);
}

export function selectionMatrix(source: SVGElement, parent: paper.Matrix, css: CSSStyleDeclaration) {
  const individual = [css.scale, css.rotate, css.translate, css.offsetPath].some((value) => value && value !== 'none');

  // A stylesheet can replace or cancel the SVG transform list.
  if (!individual && (!css.transformBox || css.transformBox === 'view-box')) {
    if (css.transform === 'none') return parent.clone();

    if (!css.transform) return elementMatrix(source, parent);
  }

  const { a, b, c, d, e, f } = renderedLocalMatrix(source);

  return parent.clone().append(new paper.Matrix(a, b, c, d, e, f));
}

export function prepareShape(source: SVGElement, parent: paper.Matrix, css: CSSStyleDeclaration) {
  const copy = copyGeometry(source, css);
  const matrix = selectionMatrix(source, parent, css);
  const { a, b, c, d, tx, ty } = matrix;

  check(matrix.isInvertible());

  const scale = Math.abs(a * c + b * d) < 1e-8 && Math.abs(a * a + b * b - c * c - d * d) < 1e-8 ? Math.hypot(a, b) : 0;
  const { cap, join, miter, width } = copyStyle(source, copy, scale, css);
  const path = shapePath(copy);

  check(path);

  const dots: paper.Point[] = [];
  let data = new SVG(path).toAbs().normalizeHVZ(false);

  check(data.commands[0]?.type === SVG.MOVE_TO && data.commands.length <= 10_000);

  if (copy.localName === 'path') {
    data = paintedContours(
      data.normalizeST(),
      width > 0 ? cap : null,
      copy.getAttribute('fill-rule') === 'evenodd',
      dots,
    );
  }

  const measured = data.encode();
  const bounds = data.matrix(a, b, c, d, tx, ty).getBounds();
  let { maxX, maxY, minX, minY } = bounds;

  check(maxX > minX || maxY > minY || dots.length);

  if (!width && copy.matches('path,polygon,polyline')) {
    // A diagonal segment can have a nonempty bounding box but no painted area.
    const outline = readPaths(measured);

    if (!outline.area) {
      // Equal contours of opposite winding can cancel in the signed sum even
      // when both are painted. Reject coincident cancelling rings and lines.
      const contour = (outline.children as paper.Path[]).find((part) => part.area !== 0);

      outline.fillRule = copy.getAttribute('fill-rule') ?? 'nonzero';
      check(contour && outline.contains(contour.interiorPoint));
    }
  }

  if (width > 0) {
    // A smooth closed boundary or round caps and joins sweep a disk around the
    // centreline. Under an affine transform the disk projects to these two radii.
    if (
      copy.matches('ellipse,circle') ||
      (copy.matches('rect') && /a/i.test(path)) ||
      (join === 'round' && cap === 'round')
    ) {
      const dx = (width / 2) * Math.hypot(a, c);
      const dy = (width / 2) * Math.hypot(b, d);

      minX -= dx;
      maxX += dx;
      minY -= dy;
      maxY += dy;
    } else {
      // Paper measures cap normals and miter intersections after a rigid transform.
      // Do not let it approximate SVG arcs with cubics or distort a non-uniform pen.
      check(scale > 0 && !/a/i.test(path));

      const outline = readPaths(measured);

      outline.transform(matrix);
      outline.strokeColor = new paper.Color('black');
      outline.strokeWidth = width * scale;
      outline.strokeCap = cap;
      outline.strokeJoin = join;
      outline.miterLimit = miter;

      const box = outline.strokeBounds;

      minX = box.left;
      maxX = box.right;
      minY = box.top;
      maxY = box.bottom;

      // Paper cannot derive normals for a zero-length segment. SVG paints
      // a centred cap in local coordinates even when there is no tangent.
      if (dots.length) {
        const radius = (width / 2) * (cap === 'square' ? Math.abs(a) + Math.abs(c) : scale);

        for (const dot of dots) {
          const { x, y } = matrix.transform(dot);

          minX = Math.min(minX, x - radius);
          maxX = Math.max(maxX, x + radius);
          minY = Math.min(minY, y - radius);
          maxY = Math.max(maxY, y + radius);
        }
      }
    }
  }

  check([minX, minY, maxX, maxY].every(Number.isFinite) && maxX > minX && maxY > minY);

  return { copy, matrix, maxX, maxY, minX, minY };
}
