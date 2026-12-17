import { corners, readGeometry } from '@core/app/components/dialogs/smartNest/partGeometry';
import {
  bounds,
  inspectPlacement,
  type NestJob,
  type NestResult,
  transformPoint,
} from '@core/app/components/dialogs/smartNest/placement';
import { trySwiftray } from '@core/app/components/dialogs/smartNest/swiftray';
import NS from '@core/app/constants/namespaces';
import { convexHull } from '@core/app/svgedit/autoAlign/utils/getMinAreaRect';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { resolveLocalHref } from '@core/app/svgedit/utils/href';
import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { Path } from '@core/helpers/clipper/offset/constants';
import type { IPoint, IRect } from '@core/interfaces/ISVGCanvas';

import type { DesignGeometry, DesignPlacement } from './layout';

// Usable paths in an imported SVG live in its original symbol, not its raster display proxy.
function vectorPaths(element: SVGElement) {
  let source: Element | null = element;
  let instance: DOMMatrix | undefined;

  if (element.matches('use[data-svg]')) {
    const symbol = resolveLocalHref(element);
    const original = symbol?.getAttribute('data-origin-symbol');

    source = original ? document.getElementById(original) : symbol;

    if (!source?.matches('symbol:not([viewBox])')) throw new Error('Unsupported SVG viewport');

    instance = matrixToCanvas(element).translate(Number(element.getAttribute('x')), Number(element.getAttribute('y')));
  }

  const shapes = source.matches('g,symbol') ? Array.from(source.querySelectorAll('*')) : [source];
  const paths: SVGPathElement[] = [];

  if (shapes.length > 256) throw new Error('Complex nest geometry');

  for (const shape of shapes) {
    if (shape instanceof SVGElement && shape.style.transform) throw new Error('Unsupported CSS transform');

    if (shape.matches('g,desc,title') || shape.closest('defs')?.closest('symbol') === source) continue;

    if (!shape.matches('path,polygon,polyline,circle,ellipse,rect,line')) throw new Error('Unsupported nest geometry');

    // A detached copy flattens ancestor transforms for Smart Nest without altering the edit tree.
    const path = document.createElementNS(NS.SVG, 'path');
    const { a, b, c, d, e, f } = instance ? instance.multiply(matrixToCanvas(shape)) : matrixToCanvas(shape);

    path.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${e} ${f})`);
    path.setAttribute('d', shapePath(shape));
    paths.push(path);
  }

  return paths;
}

// Smart Nest samples curved paths within 0.2 editor units. Restore that tolerance
// outside the chords so two curves cannot intersect even with zero requested gap.
function padCurves(points: IPoint[]): IPoint[] | undefined {
  const lib = getClipperLib();
  const scale = 1000;
  const offset = new lib.ClipperOffset();
  const result: Path[] = [];

  offset.AddPath(
    points.map(({ x, y }) => ({ X: Math.round(x * scale), Y: Math.round(y * scale) })),
    lib.JoinType.jtSquare,
    lib.EndType.etClosedPolygon,
  );
  offset.Execute(result, 0.3 * scale);

  if (result.length === 1 && result[0].length <= 2048) {
    return result[0].map(({ X, Y }) => ({ x: X / scale, y: Y / scale }));
  }
}

export function readOutline(elements: SVGElement[], box: IRect): IPoint[] | undefined {
  if (elements.length > 64) return;

  try {
    const paths = elements.flatMap(vectorPaths);

    if (
      !paths.length ||
      paths.length > 64 ||
      paths.reduce((n, path) => n + path.getAttribute('d')!.length, 0) > 256000
    ) {
      return;
    }

    const runs = paths.flatMap((path) => readGeometry([path]).runs);
    const vertices = runs.flatMap((run) => run.points);

    if (vertices.length < 3 || vertices.length > 2048) return;

    // Keep a concave perimeter. For multiple layers or disconnected artwork, a hull
    // preserves the entire design, including stray marks outside the main perimeter.
    const ring =
      runs.length === 1 && runs[0].kind !== 'open'
        ? vertices
        : convexHull(vertices.map(({ x, y }) => [x, y])).map(([x, y]) => ({ x, y }));
    const local = ring.map(({ x, y }) => ({ x: x - box.x, y: y - box.y }));
    const { maxX, maxY, minX, minY } = bounds(local);

    const curved = paths.some((path) => /[acqst]/i.test(path.getAttribute('d')!));
    const tolerance = curved ? 0.3 : 0.001;

    if (![minX, minY, maxX - box.width, maxY - box.height].every((v) => Math.abs(v) <= tolerance)) return;

    return curved ? padCurves(local) : local;
  } catch {
    // Images, text, unsupported references and complex paths reserve their entire box.
    return;
  }
}

const rectangle = ({ height, width }: IRect) => corners(0, 0, width, height);

function validateSheets(job: NestJob, designs: DesignGeometry[], result: NestResult): DesignPlacement[][] | undefined {
  if (result.paths.length || result.placements.flat().length !== designs.length) return;

  const seen = new Set<number>();
  const width = job.boundary.maxX - job.spacing;
  const height = job.boundary.maxY - job.spacing;
  const pages: DesignPlacement[][] = [];

  // Smart Nest verifies one sheet per call. Translate local IDs only for validation.
  for (const sheet of result.placements) {
    const parts = sheet.map(({ id }) => job.parts[id]);

    if (sheet.some(({ id }) => !Number.isInteger(id) || !job.parts[id])) return;

    const placements = [sheet.map((move, id) => ({ ...move, id }))];

    if (inspectPlacement({ ...job, parts }, { paths: [], placements }).type !== 'ready') return;

    const page: DesignPlacement[] = [];

    for (const move of sheet) {
      const { id: index, rotation } = move;

      if (seen.has(index)) return;

      seen.add(index);

      // Swiftray rotates around the origin. The importer positions the post-rotation box.
      const box = bounds(rectangle(designs[index]).map((point) => transformPoint(point, move)));

      if (box.minX < -0.001 || box.minY < -0.001 || box.maxX > width + 0.001 || box.maxY > height + 0.001) return;

      page.push({ index, rotation, x: Math.max(0, box.minX), y: Math.max(0, box.minY) });
    }

    pages.push(page);
  }

  return pages;
}

export function nestDesigns(
  designs: DesignGeometry[],
  width: number,
  height: number,
  spacing: number,
  fallback: DesignPlacement[][],
  signal?: AbortSignal,
): Promise<DesignPlacement[][]> {
  const job: NestJob = {
    // The solver reserves spacing on all four edges. Only the gap *between* files is requested.
    boundary: { maxX: width + spacing, maxY: height + spacing, minX: -spacing, minY: -spacing },
    parts: designs.map((design) => ({ label: '', points: design.outline ?? rectangle(design) })),
    rotations: 4,
    spacing,
  };

  return new Promise((resolve) => {
    let best = fallback;
    let stop: (() => void) | undefined;
    const finish = () => {
      signal?.removeEventListener('abort', finish);
      clearTimeout(timer);
      stop?.();
      resolve(best);
    };
    const timer = setTimeout(finish, 5000);

    if (signal?.aborted) {
      finish();

      return;
    }

    signal?.addEventListener('abort', finish, { once: true });

    const receive = (result: NestResult) => {
      if (result.placements.length > best.length) return false;

      const pages = validateSheets(job, designs, result);

      if (pages) best = pages;

      return Boolean(pages);
    };

    try {
      stop = trySwiftray(job, receive, finish);
    } catch (error) {
      console.warn('Could not start nesting worker', error);
    }

    if (!stop) finish();
  });
}
