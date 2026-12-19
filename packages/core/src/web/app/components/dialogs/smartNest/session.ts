import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { isBitmap } from '@core/app/svgedit/bitmapInstances/model';
import { canMergeOutlines } from '@core/app/svgedit/commonLine/jobScene';
import { expandToGroups, splitIntoUnits } from '@core/app/svgedit/group/crossLayerGroup';
import { wrapGroupsAsUnits } from '@core/app/svgedit/group/groupUnits';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import { moveElements } from '@core/app/svgedit/operations/move';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import type { CameraStock } from './cameraStock';
import { sharedCuts } from './commonCuts';
import { center, corners, readGeometry, type SourceGeometry } from './partGeometry';
import { physicalParts, type Piece } from './physicalParts';
import type { NestJob, NestPart, NestReport, NestResult, Placement } from './placement';
import { bounds, inspectPlacement, transformPoint } from './placement';
import { type CustomStock, InvalidStockError, onReferenceLayer, readStock, stockOptions } from './stock';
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

export function nestPartSizes(elements: SVGElement[]) {
  const units = splitIntoUnits(expandToGroups(elements) as SVGElement[]);

  return physicalParts(units.map(readGeometry)).map(({ points }) => {
    const { maxX, maxY, minX, minY } = bounds(points);

    return { height: maxY - minY, width: maxX - minX };
  });
}

const readPart = ({ cutouts, members, points }: Piece, units: SVGElement[][]): NestPart => {
  const unit = members.flatMap((index) => units[index]);
  const [elem] = unit;
  const names = unit.map((member) => member.getAttribute('data-object-name') || '#' + member.id.replace(/^svg_/, ''));
  const label = members.length > 1 ? names[0] + ' +' + (names.length - 1) : names.join(', ');
  const canvasId = useCanvasesStore.getState().activeCanvasId;
  const locate = () => {
    if (useCanvasesStore.getState().activeCanvasId !== canvasId || unit.some((member) => !member.isConnected)) return;

    elem.scrollIntoView({ block: 'center', inline: 'center' });
    unit.forEach((member) =>
      member.animate([{ outline: '3px dashed currentColor' }, { outline: '3px dashed currentColor' }], 1800),
    );
  };

  return { cutouts, label, locate, points };
};

// Re-read the SVG after the editor has absorbed its transforms. For example, a path can
// have a rotation pivot away from its current center after an asymmetric corner edit.
const verifyMove = (unit: SVGElement[], before: SourceGeometry, move: Placement) => {
  const actual = readGeometry(unit);
  const shift = before.groupBox ? move.rotation / 90 : 0;

  // Compare the original artwork, not its 1 mm padding or a virtual cut.
  // Check every member, including scores and images invisible to the solver.
  if (
    actual.runs.length !== before.runs.length ||
    !before.runs.every(({ points }, j) => {
      const after = actual.runs[j].points;

      return (
        points.length === after.length &&
        points.every((p, i) => {
          const expected = transformPoint(p, move);
          const point = after[(i + shift) % after.length];

          return Math.hypot(point.x - expected.x, point.y - expected.y) <= 0.01;
        })
      );
    })
  ) {
    throw new Error('Smart Nest placement differs from preview');
  }

  return actual;
};

// SVGTransformList serializes pivots with only six significant digits in
// Chromium. Preserve the real center when history or a saved SVG reparses it.
function preservePivot(element: SVGElement) {
  const list = (element as SVGGraphicsElement).transform?.baseVal;

  if (list?.numberOfItems !== 1) return;

  const transform = list.getItem(0);

  if (transform.type !== SVGTransform.SVG_TRANSFORM_ROTATE) return;

  // A rotation about p has translation (I - R)p.
  const { a, b, c, d, e, f } = transform.matrix;
  const det = (1 - a) * (1 - d) - b * c;

  if (Math.abs(det) < 1e-8) return;

  const cx = ((1 - d) * e + c * f) / det;
  const cy = (b * e + (1 - a) * f) / det;

  element.setAttribute('transform', 'rotate(' + transform.angle + ' ' + cx + ' ' + cy + ')');
}

// Record the actual attribute changes, including those pushed into a group's children. A failed
// write can then be rolled back before the editor receives a change event or a history command.
const apply = (
  elements: SVGElement[],
  units: SVGElement[][],
  geometry: SourceGeometry[],
  pieces: Piece[],
  { common, placements }: Extract<NestReport, { type: 'ready' }>,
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
        for (const index of pieces[move.id].members) {
          const elem = elems[index] as SVGElement;
          const { localMatrix } = geometry[index];

          if (localMatrix) {
            // Apply the solver's rigid motion to the same frame used for sampling.
            // An inline x/y would otherwise override the editor's rewritten attributes.
            const { a, b, c, d, e, f } = new DOMMatrix()
              .translate(move.x, move.y)
              .rotate(move.rotation)
              .multiply(localMatrix);

            elem.removeAttribute('transform-origin');

            if (elem.hasAttribute('style')) {
              for (const property of ['transform-origin', 'transform-box', 'translate', 'rotate', 'scale']) {
                elem.style.removeProperty(property);
              }
            }

            elem.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${e} ${f})`);
            continue;
          }

          const origin = center(getBBox(elem));
          const target = transformPoint(origin, move);

          // The worker rotates about (0, 0). The editor rotates about the object's center.
          if (move.rotation) setRotationAngle(elem, (getRotationAngle(elem) + move.rotation) % 360);

          moveElements([target.x - origin.x], [target.y - origin.y], [elem], false, true);
        }
      }
    } finally {
      unwrap();
    }

    for (const element of elements) preservePivot(element);

    const actual: IPoint[][] = [];

    for (const move of placements) {
      for (const index of pieces[move.id].members) {
        const placed = verifyMove(units[index], geometry[index], move);

        if (common) actual.push(placed.runs[0].points);
      }
    }

    // An SVG transform can be rounded when the editor absorbs it. Never
    // promise a common cut if the actual edges no longer share a line.
    if (common && Math.abs(sharedCuts(actual).length - common.length) > 0.01) {
      throw new Error('Smart Nest shared edges differ from preview');
    }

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

function eligibleLayer(units: SVGElement[][], sources: SVGElement[]) {
  const layer = sources[0]?.parentElement;
  const root = layer?.parentElement;

  if (units.length < 2 || units.length !== sources.length || !layer || !root || root.id !== 'svgcontent') return;

  if (sources.some((elem) => elem.parentElement !== layer || elem.hasAttribute('data-tabs'))) return;

  const workarea = root.getAttribute('data-workarea') || useDocumentStore.getState().workarea;

  return canMergeOutlines(root, layer, sources, workarea) ? layer : undefined;
}

export const startNest = (
  engine: NestEngine,
  elements: SVGElement[],
  config: NestConfig,
  publish: (report: NestReport) => void,
  source?: CameraStock | CustomStock | SVGElement,
) => {
  const sources = expandToGroups(elements) as SVGElement[];
  const boundary = { ...workareaManager.boundary };
  const stockElement = source instanceof SVGElement ? source : undefined;
  const fixed = source instanceof SVGElement ? undefined : source;

  if (fixed && !fixed.isCurrent()) throw new InvalidStockError();

  const stock = fixed?.stock ?? (stockElement && readStock(stockElement, boundary));
  const stockLayer = stockElement?.parentElement;

  // A cross-layer group may expand back into the reference layer.
  if (sources.some(onReferenceLayer) || (stockElement && sources.includes(stockElement))) throw new InvalidStockError();

  const units = splitIntoUnits(sources);
  const geometry = units.map(readGeometry);
  const pieces = physicalParts(geometry);
  const parts = pieces.map((piece) => readPart(piece, units));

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

  const mergeLayer =
    config.spacing === 0 &&
    parts.length === units.length &&
    geometry.every(({ runs }) => runs.length === 1 && runs[0].kind === 'cut')
      ? eligibleLayer(units, sources)
      : undefined;
  const job: NestJob = { ...config, boundary, mergeLines: Boolean(mergeLayer), parts, stock };
  const requiresSwiftray = Boolean(stock || mergeLayer);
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
  // Clearing the selection reapplies the layer's display filter to bitmaps.
  // That paint-only refresh leaves the measured image frame unchanged.
  const checkChanges = (records: MutationRecord[]) => {
    if (
      records.some(
        ({ attributeName, target }) =>
          attributeName !== 'filter' || !(target instanceof SVGElement) || !isBitmap(target),
      )
    ) {
      invalidate();
    }
  };
  const observer = new MutationObserver(checkChanges);
  const unsubscribe = useCanvasesStore.subscribe((state) => state.activeCanvasId, invalidate);

  for (const element of stockElement ? [...sources, stockElement] : sources) {
    observer.observe(element, { attributes: true, characterData: true, childList: true, subtree: true });
  }

  if (stockLayer) observer.observe(stockLayer, { attributes: true });

  // A layer can switch from cutting to scoring without touching its children.
  for (const layer of new Set(sources.map((node) => node.closest('g.layer')))) {
    if (layer) observer.observe(layer, { attributes: true });
  }

  const stop = () => {
    active = false;
    unsubscribe();

    checkChanges(observer.takeRecords());

    observer.disconnect();
    stopSearch?.();
  };

  const receive = (result: NestResult): boolean => {
    if (!active || dirty) return false;

    let candidate: NestReport;

    try {
      candidate = inspectPlacement(job, result);

      if (mergeLayer && candidate.type === 'ready') candidate.common = sharedCuts(candidate.outlines);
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

      // Rectangular fallback cannot enforce a stock contour or prefer shared cuts.
      if (requiresSwiftray) {
        if (report.type === 'empty') {
          report = { type: 'invalid' };
          publish(report);
        }

        return;
      }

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

    if (!stopSearch && requiresSwiftray) throw new Error('Smart Nest requires Swiftray for these settings');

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
      (!fixed || fixed.isCurrent()) &&
      (!stockElement || (stockElement.parentElement === stockLayer && stockOptions().includes(stockElement))) &&
      (!mergeLayer || eligibleLayer(units, sources) === mergeLayer) &&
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
      apply(sources, units, geometry, pieces, report);

      return { applied: true, restoreSelection: true };
    } catch (error) {
      console.error('Failed to apply Smart Nest', error);
      publish({ type: 'invalid' });

      return { applied: false, restoreSelection: true };
    }
  };
};
