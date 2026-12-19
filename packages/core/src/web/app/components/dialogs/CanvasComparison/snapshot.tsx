import React from 'react';

import paper from 'paper';
import { SVGPathData } from 'svg-pathdata';

import { getShownCanvasGroups } from '@core/app/components/beambox/CanvasesPanel/getShownCanvasGroups';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { elementMatrix, readPaths, shapePath } from '@core/app/svgedit/dashes/geometry';
import { readPattern } from '@core/app/svgedit/dashes/pattern';
import { isSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { isTransform, toFragmentElement } from '@core/helpers/myAssets/fragment';

interface Drawing {
  name: string;
  outlines: React.ReactNode[];
}

export interface Comparison {
  bounds: { height: number; width: number; x: number; y: number };
  current: Drawing;
  reference: Drawing;
}

type Problem = { issue: 'alignment' | 'dashed' | 'empty' | 'failed' | 'text' | 'unsupported'; name?: string };

const geometry = new Set('cx cy d height points r rx ry width x x1 x2 y y1 y2'.split(' '));

const initialPaint = {
  color: 'black',
  dashed: false,
  fill: 'black',
  fillOpacity: '1',
  fillRule: 'nonzero',
  stroke: 'none',
  strokeLinecap: 'butt',
  strokeOpacity: '1',
  strokeWidth: '1',
  visibility: 'visible',
};
const visible = (paint: string, opacity: string) => {
  const color = paint.trim().toLowerCase();

  if (['none', 'transparent'].includes(color) || Number.parseFloat(opacity) <= 0) return false;

  if (/^#(?:[\da-f]{3}0|[\da-f]{6}00)$/.test(color)) return false;

  const channels = color
    .match(/^rgba?\((.+)\)$/)?.[1]
    .trim()
    .split(/[\s,/]+/);

  return channels?.length !== 4 || Number.parseFloat(channels[3]) > 0;
};

// An open fill closes each subpath separately. Collinear points cannot enclose a fill,
// but signed area alone would also discard self-intersecting paths such as a bow tie.
function canHaveArea(path: SVGPathData): boolean {
  let origin: undefined | { x: number; y: number };
  let next: undefined | { x: number; y: number };

  const offLine = (x: number, y: number) => {
    if (!origin) return false;

    if (!next) {
      if (x !== origin.x || y !== origin.y) next = { x, y };

      return false;
    }

    return (x - origin.x) * (next.y - origin.y) !== (y - origin.y) * (next.x - origin.x);
  };

  for (const command of path.commands) {
    if (command.type === SVGPathData.MOVE_TO) {
      origin = command;
      next = undefined;
    } else if (
      command.type === SVGPathData.LINE_TO ||
      command.type === SVGPathData.QUAD_TO ||
      command.type === SVGPathData.CURVE_TO
    ) {
      if (command.type !== SVGPathData.LINE_TO && offLine(command.x1, command.y1)) return true;

      if (command.type === SVGPathData.CURVE_TO && offLine(command.x2, command.y2)) return true;

      if (offLine(command.x, command.y)) return true;
    } else if (command.type !== SVGPathData.CLOSE_PATH) {
      return true;
    }
  }

  return false;
}

// A stroke-only preview needs explicit close commands for the edges SVG fills implicitly.
// Allocate a new command list only when an interior subpath needs closing.
function closeFills(path: SVGPathData) {
  let subpaths = 0;
  let closed: typeof path.commands | undefined;
  let open = false;

  for (const [index, command] of path.commands.entries()) {
    if (command.type === SVGPathData.MOVE_TO) subpaths++;

    if (command.type === SVGPathData.MOVE_TO && open) {
      closed ??= path.commands.slice(0, index);
      closed.push({ type: SVGPathData.CLOSE_PATH });
    }

    closed?.push(command);
    open = command.type !== SVGPathData.CLOSE_PATH;
  }

  if (closed) path.commands = closed;

  if (open) path.commands.push({ type: SVGPathData.CLOSE_PATH });

  return { changed: Boolean(closed || open), compound: subpaths > 1 };
}

// Coincident polygon edges can cancel an entire compound fill. Count exact edges
// in one pass, retaining direction only for nonzero winding. Curves and unmatched
// edges are kept, so a zero signed area alone never hides a visible intersection.
function cancels(path: SVGPathData, evenOdd: boolean): boolean {
  const edges = new Map<string, number>();
  let start = '';
  let from = '';

  for (const command of path.commands) {
    if (command.type === SVGPathData.MOVE_TO) {
      start = `${command.x},${command.y}`;
      from = start;
      continue;
    }

    if (command.type !== SVGPathData.LINE_TO && command.type !== SVGPathData.CLOSE_PATH) return false;

    const to = command.type === SVGPathData.CLOSE_PATH ? start : `${command.x},${command.y}`;

    if (from === to) continue;

    const key = from < to ? `${from} ${to}` : `${to} ${from}`;
    const count = (edges.get(key) ?? 0) + (from < to ? 1 : -1);

    if (evenOdd ? count % 2 === 0 : count === 0) edges.delete(key);
    else edges.set(key, count);

    from = to;
  }

  return edges.size === 0;
}

// Measure a detached outline in bed coordinates. The inactive canvas's CSS mask
// and the temporary selection copy both make screen measurements unreliable.
const onBed = (
  shape: Element,
  matrix: paper.Matrix,
  hasStroke: boolean,
  linecap: string,
  fillRule: string | undefined,
  props: Record<string, string>,
) => {
  const { height, minY: top, width } = workareaManager;
  const bottom = top + height;
  const d = shapePath(shape);

  if (!d) return false;

  const path = new SVGPathData(d).toAbs().normalizeHVZ(false);

  if (!hasStroke && !canHaveArea(path)) return false;

  if (fillRule && (shape.localName === 'path' || shape.localName === 'polyline')) {
    const { changed, compound } = closeFills(path);

    if (!hasStroke && compound && cancels(path, fillRule === 'evenodd')) return false;

    if (compound && !hasStroke && fillRule === 'nonzero') {
      // A same-winding nested loop isn't a boundary of the filled region.
      // Bound the extra containment work to modest compound outlines.
      if (path.commands.length > 2048) return 'unsupported';

      const shape = readPaths(path.encode());

      if (shape.children.length > 128) return 'unsupported';

      props.d = shape.reorient(true).pathData;
      delete props.points;
    } else if (changed) {
      props.d = path.encode();
      delete props.points;
    }
  }

  path.matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.tx, matrix.ty);

  const { maxX, maxY, minX, minY } = path.getBounds();

  if (maxX < 0 || minX > width || maxY < top || minY > bottom) return false;

  if (maxX === minX && maxY === minY) {
    if (
      !hasStroke ||
      !['round', 'square'].includes(linecap) ||
      !path.commands.some((cmd) => cmd.type !== SVGPathData.MOVE_TO)
    ) {
      return false;
    }

    props.strokeLinecap = linecap;

    return true;
  }

  if (minX >= 0 && maxX <= width && minY >= top && maxY <= bottom) return true;

  // At the edge, check the perimeter. A box surrounding the whole bed can
  // overlap it without leaving a single visible outline.
  const outline = readPaths(path.encode());
  const bed = new paper.Path.Rectangle({ insert: false, point: [0, top], size: [width, height] });

  return (
    outline.intersects(bed) ||
    (outline.children as paper.Path[]).some((part) => part.length > 0 && bed.bounds.contains(part.firstSegment.point))
  );
};

// The inactive canvas has a CSS display mask on its layer. Use the document's own
// visibility, including hidden members of a group, never that editor-only mask.
function outlines(
  nodes: Iterable<Element>,
  inherited = initialPaint,
  parent = new paper.Matrix(),
): Problem | React.ReactNode[] {
  const result: React.ReactNode[] = [];

  for (const node of nodes) {
    // Beam stores its colour filter definition alongside the artwork of every
    // layer. A shape that actually uses a filter is rejected below.
    if (node.matches('title, desc, metadata, defs, filter, [data-imageborder="true"]')) continue;

    const { style } = node as SVGElement;
    const attr = (key: string) => {
      const value = style.getPropertyValue(key) || node.getAttribute(key);

      return value === 'inherit' ? null : value;
    };

    if (attr('display') === 'none' || Number.parseFloat(attr('opacity') ?? '1') <= 0) continue;

    // Visibility is inherited and can be overridden by a descendant, unlike display.
    const visibility = attr('visibility') || inherited.visibility;

    if (node.localName !== 'g' && ['collapse', 'hidden'].includes(visibility)) continue;

    if (node.matches('text, [data-textpath-g]')) return { issue: 'text' };

    let transform = node.getAttribute('transform') || undefined;
    const clip = attr('clip-path');

    if (
      node.matches('[data-stl], [data-pass-through], [data-clipRect], [mask], [filter]') ||
      (clip && clip !== 'none' && !(node.matches('g.layer') && clip === 'url(#scene_mask)')) ||
      (transform && !isTransform(transform)) ||
      (style.offsetPath && style.offsetPath !== 'none') ||
      style.transform ||
      style.translate ||
      style.rotate ||
      style.scale ||
      style.mask ||
      style.filter
    ) {
      return { issue: 'unsupported' };
    }

    const origin = attr('transform-origin');
    let matrix = parent;

    if (transform && origin) {
      // Absolute origins use the SVG viewport. Box-relative origins need layout
      // and cannot be measured reliably on the inactive canvas.
      const coords = origin
        .trim()
        .split(/\s+/)
        .map((value) => Number(value.replace(/px$/i, '')));

      if (attr('transform-box') || coords.length !== 2 || !coords.every(Number.isFinite)) {
        return { issue: 'unsupported' };
      }

      const [x, y] = coords;

      matrix = elementMatrix(node, parent.clone().translate(new paper.Point(x, y))).translate(new paper.Point(-x, -y));
      transform = `translate(${x} ${y}) ${transform} translate(${-x} ${-y})`;
    } else if (transform) {
      matrix = elementMatrix(node, parent);
    }

    if (!matrix.isInvertible()) continue;

    const dash = attr('stroke-dasharray');
    const color = attr('color') || inherited.color;
    const resolve = (value: string) => (value.toLowerCase() === 'currentcolor' ? color : value);
    const paint = {
      color,
      dashed: dash ? dash.split(/[\s,]+/).some((value) => Number.parseFloat(value) > 0) : inherited.dashed,
      fill: attr('fill') || inherited.fill,
      fillOpacity: attr('fill-opacity') || inherited.fillOpacity,
      fillRule: attr('fill-rule') || inherited.fillRule,
      stroke: attr('stroke') || inherited.stroke,
      strokeLinecap: attr('stroke-linecap') || inherited.strokeLinecap,
      strokeOpacity: attr('stroke-opacity') || inherited.strokeOpacity,
      strokeWidth: attr('stroke-width') || inherited.strokeWidth,
      visibility,
    };

    if (node.localName === 'g') {
      const children = outlines(node.children, paint, matrix);

      if ('issue' in children) return children;

      if (children.length) {
        result.push(
          <g key={result.length} transform={transform}>
            {children}
          </g>,
        );
      }

      continue;
    }

    // The saved-artwork validator refuses external references, event handlers,
    // text, images and unknown elements. Keep just the validated geometry.
    const fragment = toFragmentElement(node);

    if ('issue' in fragment) return { issue: 'unsupported' };

    if (Array.from(style).some((name) => geometry.has(name))) return { issue: 'unsupported' };

    const hasFill = node.localName !== 'line' && visible(resolve(paint.fill), paint.fillOpacity);
    const hasStroke = visible(resolve(paint.stroke), paint.strokeOpacity) && Number.parseFloat(paint.strokeWidth) > 0;

    if (!hasFill && !hasStroke) continue;

    const props: Record<string, string> = {};

    for (const { name, value } of fragment.element.attributes) {
      if (!geometry.has(name)) continue;

      props[name] = value;

      if (/px$/i.test(value)) fragment.element.setAttribute(name, value.slice(0, -2));
    }

    const onCanvas = onBed(
      fragment.element,
      matrix,
      hasStroke,
      paint.strokeLinecap,
      hasFill ? paint.fillRule : undefined,
      props,
    );

    if (onCanvas === 'unsupported') return { issue: 'unsupported' };

    if (!onCanvas) continue;

    // A style can conceal a dash attribute still used to segment the output.
    if (
      hasStroke &&
      (paint.dashed ||
        readPattern(node).length ||
        (style.strokeDasharray &&
          node
            .getAttribute('stroke-dasharray')
            ?.split(/[\s,]+/)
            .some((v) => Number.parseFloat(v) > 0)))
    ) {
      return { issue: 'dashed' };
    }

    result.push(
      React.createElement(props.d ? 'path' : fragment.element.localName, {
        ...props,
        key: result.length,
        transform,
        vectorEffect: 'non-scaling-stroke',
      }),
    );
  }

  return result;
}

/** Canvas records contain only an ID and a name. Both sets of layers belong to
 * one document SVG, with one work area and one machine origin (including minY).
 * Never fit to each version's object bounds, which would hide a translation. */
export function captureComparison(referenceId: string): Comparison | Problem {
  try {
    const { activeCanvasId, canvases } = useCanvasesStore.getState();
    const { height, minY, width } = workareaManager;
    const root = document.getElementById('svgcontent');
    const { mode } = useCanvasStore.getState();

    if (!root || referenceId === activeCanvasId || mode !== CanvasMode.Draw || isSymbolEditing()) {
      return { issue: 'failed' };
    }

    const viewBox = root
      .getAttribute('viewBox')
      ?.trim()
      .split(/[\s,]+/)
      .map(Number);

    if (
      ![height, width, minY].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      (viewBox && (viewBox.length !== 4 || viewBox.some((value, i) => value !== [0, 0, width, height][i]))) ||
      useDocumentStore.getState().rotary_mode ||
      isInnerEngravingActive()
    ) {
      return { issue: 'alignment' };
    }

    const read = (id: string): Drawing | Problem => {
      const index = canvases.findIndex((record) => record.id === id);

      if (index < 0) return { issue: 'failed' };

      const label = canvases[index].name;
      const name = canvases.some((other) => other.name === label && other.id !== id)
        ? `(${index + 1}) ${label}`
        : label;
      const drawing = outlines(getShownCanvasGroups(id));

      if ('issue' in drawing) return { ...drawing, name };

      return drawing.length ? { name, outlines: drawing } : { issue: 'empty', name };
    };
    const current = read(activeCanvasId);

    if ('issue' in current) return current;

    const reference = read(referenceId);

    if ('issue' in reference) return reference;

    return { bounds: { height, width, x: 0, y: minY }, current, reference };
  } catch {
    return { issue: 'failed' };
  }
}
