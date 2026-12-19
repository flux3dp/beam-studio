import { SVGPathData as SVG } from 'svg-pathdata';

import { fullColorModules, type LayerModuleType, UVModules } from '@core/app/constants/layer-module/layer-modules';
import { presetNames } from '@core/app/constants/presetNames';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getBBox, getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import { hasIndividualTransform, renderedLocalMatrix } from '@core/app/svgedit/utils/renderedLocalMatrix';
import { stitchContours } from '@core/helpers/path/stitchContours';
import { getSVGEdit } from '@core/helpers/svg-editor-helper';
import type { IPoint, IRect } from '@core/interfaces/ISVGCanvas';

import { sampleArc, sampleCubic } from './curvedStock';
import { stockLayer } from './stock';

export interface Run {
  kind: 'art' | 'cut' | 'open' | 'score';
  points: IPoint[];
}

export interface SourceGeometry {
  // An existing cross-layer group has an axis-aligned, canvas-space box.
  groupBox?: boolean;
  // Geometry defined by CSS or an explicit pivot must retain its local coordinates.
  localMatrix?: DOMMatrix;
  runs: Run[];
  width: number;
}

export const corners = (x: number, y: number, right: number, bottom: number): IPoint[] => [
  { x, y },
  { x: right, y },
  { x: right, y: bottom },
  { x, y: bottom },
];

export const center = (box: IRect): IPoint => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

const boxRing = ({ height, width, x, y }: IRect) => corners(x, y, x + width, y + height);
const distance = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);

function roleOf(elem: SVGElement): Run['kind'] {
  if (!elem.matches('path,polygon,polyline,rect,circle,ellipse,line')) return 'art';

  const layer = stockLayer(elem);
  const moduleId = Number(layer?.getAttribute('data-module')) as LayerModuleType;
  const preset = presetNames[layer?.getAttribute('data-configName') ?? '']?.preset;
  const fill = elem.style.fill || elem.getAttribute('fill');
  const opacity = elem.style.fillOpacity || elem.getAttribute('fill-opacity');

  if (fill && fill !== 'none' && fill !== 'transparent' && Number(opacity ?? 1) !== 0) return 'art';

  const dash = elem.style.strokeDasharray || elem.getAttribute('stroke-dasharray');

  if (
    layer?.matches('[data-template-score="1"],[data-fullcolor="1"]') ||
    layer?.querySelector('title')?.textContent?.split('@@')[0].trim().toLowerCase() === 'score' ||
    fullColorModules.has(moduleId) ||
    UVModules.has(moduleId) ||
    preset === 'engraving' ||
    preset === 'printing' ||
    (dash && dash !== 'none')
  ) {
    return 'score';
  }

  return 'cut';
}

// Sample with the same arc rotation and subdivision rules as the stock reader.
// Keep move boundaries. Closing an open score would invent a cut across the part.
function paths(d: string, role: Run['kind'], matrix: DOMMatrix, scale: number): Run[] {
  const result: Run[] = [];
  const tolerance = 0.2 / scale;
  let points: IPoint[] = [];
  let budget = 60000;
  const add = ({ x, y }: IPoint) => {
    if (--budget < 0 || !Number.isFinite(x + y)) throw new Error('Invalid Smart Nest geometry');

    if (!points.length || x !== points.at(-1)!.x || y !== points.at(-1)!.y) points.push({ x, y });
  };
  const finish = (closed: boolean) => {
    if (points.length >= 2) {
      const ring = points.map((p) => project(p, matrix));
      const gap = distance(ring[0], ring.at(-1)!);
      // Allow a rounded endpoint on a traced perimeter (e.g. a chimney cap).
      const loop = ring.length >= 3 && (closed || gap === 0 || (role === 'cut' && ring.length > 4 && gap <= 0.25));

      if (closed && gap && loop) ring.push(ring[0]);

      result.push({ kind: loop || (role === 'art' && ring.length >= 3) ? role : 'open', points: ring });
    }

    points = [];
  };

  if (d.length > 2_000_000) throw new RangeError('Path is too large');

  const data = new SVG(d).toAbs().normalizeHVZ(false).normalizeST().qtToC().annotateArcs();
  let start: IPoint | undefined;

  for (const cmd of data.commands) {
    if (cmd.type === SVG.MOVE_TO) {
      finish(false);
      start = cmd;
      add(cmd);
    } else if (cmd.type === SVG.CLOSE_PATH) {
      finish(true);
    } else {
      if (!points.length && start) add(start);

      if (cmd.type === SVG.LINE_TO) {
        add(cmd);
      } else if (cmd.type === SVG.CURVE_TO) {
        sampleCubic(points.at(-1)!, { x: cmd.x1, y: cmd.y1 }, { x: cmd.x2, y: cmd.y2 }, cmd, add, tolerance);
      } else if (cmd.type === SVG.ARC) {
        if (!cmd.rX || !cmd.rY) add(cmd);
        else if (distance(points.at(-1)!, cmd)) sampleArc(cmd, add, tolerance);
      }
    }
  }

  finish(false);

  if (!result.length) throw new Error('Missing Smart Nest contour');

  if (role === 'cut' && result.length > 1) {
    const fragments = result.filter((r) => r.kind === 'open').map((r) => r.points);
    const loops = stitchContours(fragments, distance, 0.25);

    if (loops.length) {
      // A path may contain both a split perimeter and independent open marks.
      const stitched = new Set(loops.flat());
      const remaining = result.filter((r) => r.kind !== 'open' || !r.points.some((p) => stitched.has(p)));

      return remaining.concat(loops.map((ring) => ({ kind: 'cut' as const, points: ring })));
    }
  }

  return result;
}

const project = ({ x, y }: IPoint, { a, b, c, d, e, f }: DOMMatrix): IPoint => ({
  x: a * x + c * y + e,
  y: b * x + d * y + f,
});

function elementGeometry(elem: SVGElement): SourceGeometry {
  const pivot =
    elem.hasAttribute('transform-origin') || elem.style.transformOrigin || hasIndividualTransform(elem.style);
  const matrix = pivot ? renderedLocalMatrix(elem) : matrixToCanvas(elem);
  const localMatrix =
    pivot || (elem.tagName === 'rect' && (elem.style.getPropertyValue('x') || elem.style.getPropertyValue('y')))
      ? matrix
      : undefined;
  const scale = Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d));
  const strokeWidth = Number.parseFloat(elem.style.strokeWidth || elem.getAttribute('stroke-width') || '0');
  const width = Math.max(10, Number.isFinite(strokeWidth) ? strokeWidth * scale : 0);
  const kind = roleOf(elem);
  const box = () => getBBox(elem, { ignoreTransform: true });
  let points: IPoint[];

  if (elem.matches('circle,ellipse')) {
    // Circumscribed tangents keep the complete ellipse inside the envelope.
    const rect = box();
    const { x, y } = center(rect);
    const step = Math.PI / 64;
    const k = 0.5 / Math.cos(step);

    points = Array.from({ length: 64 }, (_, i) => {
      const angle = (2 * i + 1) * step;

      return { x: x + rect.width * k * Math.cos(angle), y: y + rect.height * k * Math.sin(angle) };
    });
  } else {
    const d = elem.matches('path,line,polygon,polyline')
      ? shapePath(elem)
      : elem.tagName === 'rect'
        ? getSVGEdit().utilities.getPathDFromElement(elem)
        : undefined;

    if (d) return { localMatrix, runs: paths(d, kind, matrix, scale), width: /[acqst]/i.test(d) ? width + 0.4 : width };

    points = boxRing(box());
  }

  return { localMatrix, runs: [{ kind, points: points.map((p) => project(p, matrix)) }], width };
}

export function readGeometry(unit: SVGElement[]): SourceGeometry {
  if (
    unit.some(
      (elem) =>
        elem.style.transform ||
        (unit.length > 1 && hasIndividualTransform(elem.style)) ||
        !matrixToCanvas(elem.parentElement).isIdentity,
    )
  ) {
    throw new Error('Unsupported Smart Nest coordinate system');
  }

  if (unit.length === 1) return elementGeometry(unit[0]);

  const box = getBBoxFromElements(unit as SVGGraphicsElement[], { ignoreRotation: false });

  return { groupBox: true, runs: [{ kind: 'art', points: boxRing(box) }], width: 10 };
}
