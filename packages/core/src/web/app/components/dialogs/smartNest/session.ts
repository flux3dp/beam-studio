import { SVGPathData } from 'svg-pathdata';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { expandToGroups, splitIntoUnits } from '@core/app/svgedit/group/crossLayerGroup';
import { wrapGroupsAsUnits } from '@core/app/svgedit/group/groupUnits';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox, getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import getClipperLib from '@core/helpers/clipper/getClipperLib';
import { getSVGCanvas, getSVGEdit } from '@core/helpers/svg-editor-helper';
import type { IPoint, IRect } from '@core/interfaces/ISVGCanvas';

import type { NestJob, NestPart, NestReport, NestResult, Placement } from './placement';
import { inspectPlacement, transformPoint } from './placement';
import { trySwiftray } from './swiftray';

type NestConfig = Pick<NestJob, 'rotations' | 'spacing'>;

export interface NestEngine {
  config: (settings: NestConfig) => void;
  nestElements: (
    sheet: IPoint[],
    parts: Array<IPoint[] & { id: number }>,
    progress: undefined,
    onResult: (result: NestResult) => boolean,
  ) => false | void;
  stop: () => void;
}

const corners = (x: number, y: number, right: number, bottom: number): IPoint[] => [
  { x, y },
  { x: right, y },
  { x: right, y: bottom },
  { x, y: bottom },
];

const center = (box: IRect): IPoint => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

const localOutline = (elem: SVGElement): IPoint[] => {
  if (elem.tagName === 'circle' || elem.tagName === 'ellipse') {
    // Intersect adjacent tangents so the entire arc stays inside the envelope.
    // Half-step vertices preserve the four extrema of the untransformed ellipse.
    const box = getBBox(elem, { ignoreTransform: true });
    const { x, y } = center(box);
    const sides = 64;
    const step = Math.PI / sides;
    const scale = 0.5 / Math.cos(step);

    return Array.from({ length: sides }, (_, i) => {
      const angle = (2 * i + 1) * step;

      return { x: x + box.width * scale * Math.cos(angle), y: y + box.height * scale * Math.sin(angle) };
    });
  }

  // SVG permits whitespace alone between polygon coordinates. Do not insert line commands
  // between individual numbers as getPathDFromElement does for comma-separated points.
  const d =
    elem.tagName === 'polygon' || elem.tagName === 'polyline'
      ? 'M' + elem.getAttribute('points') + (elem.tagName === 'polygon' ? 'Z' : '')
      : getSVGEdit().utilities.getPathDFromElement(elem);

  if (d) {
    // The Clipper sampler expects absolute coordinate pairs and one command per segment.
    const normalized = new SVGPathData(d).toAbs().normalizeHVZ(false).normalizeST().aToC().encode();
    const paths: Array<Array<{ X: number; Y: number }>> = getClipperLib().dPathToPointPathsAndScale(
      normalized,
      { angle: 0, cx: 0, cy: 0 },
      1,
    );

    if (!paths.some((path) => path.length >= 2)) throw new Error('Missing Smart Nest contour');

    if (paths.length === 1) {
      return paths[0].map(({ X, Y }) => ({ x: X, y: Y }));
    }
  }

  const { height, width, x, y } = getBBox(elem, { ignoreTransform: true });

  return corners(x, y, x + width, y + height);
};

const outline = (unit: SVGElement[]): IPoint[] => {
  // The editor writes translations in parent coordinates. A transformed parent or a CSS
  // transform would make those coordinates differ from the solver's canvas coordinates.
  if (unit.some((elem) => elem.style.transform || !matrixToCanvas(elem.parentElement).isIdentity)) {
    throw new Error('Unsupported Smart Nest coordinate system');
  }

  if (unit.length > 1) {
    const { height, width, x, y } = getBBoxFromElements(unit as SVGGraphicsElement[], { ignoreRotation: false });

    return corners(x, y, x + width, y + height);
  }

  const [elem] = unit;
  const { a, b, c, d, e, f } = matrixToCanvas(elem);

  return localOutline(elem).map(({ x, y }) => ({ x: a * x + c * y + e, y: b * x + d * y + f }));
};

const readPart = (unit: SVGElement[]): NestPart => {
  const [elem] = unit;
  const label = unit
    .map((member) => member.getAttribute('data-object-name') || '#' + member.id.replace(/^svg_/, ''))
    .join(', ');
  const canvasId = useCanvasesStore.getState().activeCanvasId;
  const locate = () => {
    if (useCanvasesStore.getState().activeCanvasId !== canvasId || unit.some((member) => !member.isConnected)) return;

    elem.scrollIntoView({ block: 'center', inline: 'center' });
    unit.forEach((member) =>
      member.animate([{ outline: '3px dashed currentColor' }, { outline: '3px dashed currentColor' }], 1800),
    );
  };

  return { label, locate, points: outline(unit) };
};

// Re-read the SVG after the editor has absorbed its transforms. For example, a path can
// have a rotation pivot away from its current center after an asymmetric corner edit.
const verifyMove = (unit: SVGElement[], move: Placement, expected: IPoint[]) => {
  const actual = outline(unit);
  // A cross-layer group's box is always read starting at its top left.
  const shift = unit.length > 1 ? move.rotation / 90 : 0;

  if (
    actual.length !== expected.length ||
    !expected.every(({ x, y }, i) => {
      const point = actual[(i + shift) % actual.length];

      // SVG exposes float32 coordinates. Allow one micron of serialization drift.
      return Math.hypot(point.x - x, point.y - y) <= 0.01;
    })
  ) {
    throw new Error('Smart Nest placement differs from preview');
  }
};

// Record the actual attribute changes, including those pushed into a group's children. A failed
// write can then be rolled back before the editor receives a change event or a history command.
const apply = (
  elements: SVGElement[],
  units: SVGElement[][],
  { outlines, placements }: Extract<NestReport, { type: 'ready' }>,
) => {
  const observer = new MutationObserver(() => {});
  const changes = new Map<Element, Record<string, null | string>>();
  const collect = () => {
    for (const { attributeName, oldValue, target } of observer.takeRecords()) {
      const element = target as Element;

      if (!attributeName) continue;

      if (!changes.has(element)) changes.set(element, {});

      const attrs = changes.get(element)!;

      if (!(attributeName in attrs)) attrs[attributeName] = oldValue;
    }
  };

  for (const element of elements) {
    // Chromium can update transform.baseVal without an attribute mutation record. Snapshot
    // the original transform on every member, including children that inherit a group move.
    for (const node of [element, ...element.querySelectorAll('*')]) {
      changes.set(node, { transform: node.getAttribute('transform') });
    }

    observer.observe(element, { attributeOldValue: true, subtree: true });
  }

  try {
    const { elems, unwrap } = wrapGroupsAsUnits(elements);

    try {
      for (const move of placements) {
        const elem = elems[move.id] as SVGElement;
        const origin = center(getBBox(elem));
        const target = transformPoint(origin, move);

        // The worker rotates about (0, 0). The editor rotates about the object's center.
        if (move.rotation) setRotationAngle(elem, (getRotationAngle(elem) + move.rotation) % 360);

        moveElements([target.x - origin.x], [target.y - origin.y], [elem], false, true);
      }
    } finally {
      unwrap();
    }

    placements.forEach((move, i) => verifyMove(units[move.id], move, outlines[i]));
    collect();

    const batch = new history.BatchCommand('Svg Nest');

    for (const [element, attrs] of changes) {
      const command = new history.ChangeElementCommand(element, { ...attrs });

      if (Object.keys(command.newValues).length) batch.addSubCommand(command);
    }

    if (!batch.isEmpty()) {
      getSVGCanvas().call('changed', elements);
      undoManager.addCommandToHistory(batch);
    }
  } catch (error) {
    collect();
    for (const [element, attrs] of changes) {
      for (const [name, value] of Object.entries(attrs)) {
        if (value === null) element.removeAttribute(name);
        else element.setAttribute(name, value);
      }
    }
    throw error;
  } finally {
    observer.disconnect();
  }
};

export const startNest = (
  engine: NestEngine,
  elements: SVGElement[],
  config: NestConfig,
  publish: (report: NestReport) => void,
) => {
  const sources = expandToGroups(elements) as SVGElement[];
  const units = splitIntoUnits(sources);
  const parts = units.map(readPart);

  if (
    !parts.length ||
    parts.some(
      ({ points }) =>
        points.every(({ x, y }) => x === points[0].x && y === points[0].y) ||
        points.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y)),
    )
  ) {
    throw new Error('Invalid Smart Nest contour');
  }

  const boundary = { ...workareaManager.boundary };
  const job = { ...config, boundary, parts };
  const { maxX, maxY, minX, minY } = boundary;
  const revision = undoManager.getRevision();
  const parents = sources.map((element) => element.parentNode);
  let stopSearch: (() => void) | undefined;
  let dirty = false;
  let active = true;
  let report: NestReport = { type: 'empty' };
  const invalidate = () => {
    dirty = true;
  };
  const observer = new MutationObserver(invalidate);
  const unsubscribe = useCanvasesStore.subscribe((state) => state.activeCanvasId, invalidate);

  for (const element of sources) {
    observer.observe(element, { attributes: true, characterData: true, childList: true, subtree: true });
  }

  const stop = () => {
    active = false;
    unsubscribe();

    if (observer.takeRecords().length) invalidate();

    observer.disconnect();
    stopSearch?.();
  };

  const receive = (result: NestResult): boolean => {
    if (!active || dirty) return false;

    let candidate: NestReport;

    try {
      candidate = inspectPlacement(job, result);
    } catch {
      candidate = { type: 'invalid' };
    }

    if (candidate.type !== 'ready') {
      if (
        report.type === 'ready' ||
        (report.type === 'partial' && (candidate.type !== 'partial' || candidate.count <= report.count))
      ) {
        return false;
      }

      if (report.type === 'invalid' && candidate.type === 'invalid') return false;
    }

    report = candidate;
    publish(report);

    return report.type === 'ready';
  };

  const startSvgNest = () => {
    stopSearch = () => engine.stop();

    // SvgNest mutates its input in place. Keep the originals for checking spacing.
    const paths = parts.map(({ points }, id) => {
      const path = Object.assign([...points], { id });

      // SvgNest expects at least three vertices, including for a line segment.
      if (path.length === 2) path.push(path[1]);

      return path;
    });

    engine.config(config);

    if (engine.nestElements(corners(minX, minY, maxX, maxY), paths, undefined, receive) === false) {
      throw new Error('Invalid Smart Nest work area');
    }
  };

  try {
    stopSearch = trySwiftray(job, receive, () => {
      // Keep a verified first pass even when refinement times out. Continue the
      // legacy search for unsolved jobs unless a part cannot fit on its own.
      if (!active || dirty || report.type === 'ready' || (report.type === 'partial' && report.oversized.length)) return;

      try {
        startSvgNest();
      } catch {
        stopSearch?.();
        stopSearch = undefined;

        if (report.type === 'empty') {
          report = { type: 'invalid' };
          publish(report);
        }
      }
    });

    if (!stopSearch) startSvgNest();
  } catch (error) {
    stop();
    throw error;
  }

  return (commit: boolean): { applied: boolean; restoreSelection: boolean } => {
    if (!active) return { applied: false, restoreSelection: false };

    stop();

    const area = workareaManager.boundary;
    const current =
      !dirty &&
      revision === undoManager.getRevision() &&
      sources.every((el, i) => el.isConnected && el.parentNode === parents[i]) &&
      area.maxX === maxX &&
      area.maxY === maxY &&
      area.minX === minX &&
      area.minY === minY;

    if (!current || report.type !== 'ready' || !commit) {
      if (commit && (!current || report.type === 'empty')) publish(current ? report : { type: 'invalid' });

      return { applied: false, restoreSelection: current };
    }

    try {
      apply(sources, units, report);

      return { applied: true, restoreSelection: true };
    } catch (error) {
      console.error('Failed to apply Smart Nest', error);
      publish({ type: 'invalid' });

      return { applied: false, restoreSelection: true };
    }
  };
};
