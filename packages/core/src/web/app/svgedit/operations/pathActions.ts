/* eslint-disable no-fallthrough */
import * as paper from 'paper';

import constant from '@core/app/actions/beambox/constant';
import type { ISVGEditor } from '@core/app/actions/beambox/svg-editor';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import RightPanelController from '@core/app/components/beambox/RightPanel/contexts/RightPanelController';
import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import { LINKTYPE_CORNER } from '@core/app/constants/link-type-constants';
import { type CanvasMouseMode } from '@core/app/stores/canvas/canvasStore';
import { getMouseMode, setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { isMobile } from '@core/app/stores/screenStore';
import autoAlign from '@core/app/svgedit/autoAlign';
import changeAttribute from '@core/app/svgedit/history/changeAttribute';
import history from '@core/app/svgedit/history/history';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import PathNodePoint from '@core/app/svgedit/path/PathNodePoint';
import SegmentControlPoint from '@core/app/svgedit/path/SegmentControlPoint';
import selectionManager from '@core/app/svgedit/selection';
import selector, { resizeSelector } from '@core/app/svgedit/selector';
import { isNounProjectElement } from '@core/app/svgedit/utils/nounProject';
import { applyCorners } from '@core/app/svgedit/vertexCorners/apply';
import { cornerAttribute, cornerSelection, remapCorners, setCorners } from '@core/app/svgedit/vertexCorners/model';
import type { Corner } from '@core/app/svgedit/vertexCorners/utils/geometry';
import workareaManager from '@core/app/svgedit/workarea';
import updateElementColor from '@core/helpers/color/updateElementColor';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import round from '@core/helpers/math/round';
import { simplifyPathD } from '@core/helpers/path/simplifyPath';
import shortcuts from '@core/helpers/shortcuts';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { ISegment, ISVGPath, ISVGPathSeg } from '@core/interfaces/ISVGPath';
import type ISVGPathElement from '@core/interfaces/ISVGPathElement';

import { centerRotation } from '../path/centerRotation';
import Path from '../path/Path';
import {
  commitPenExtension,
  endpointsOf,
  findPenTarget,
  type PenEndpoint,
  resetPenTargets,
} from '../path/penEndpoints';
import { usePenHistory } from '../path/penHistory';
import Segment from '../path/Segment';
import { selectedCubic } from '../path/selectedPair';
import { cutAttributes, type CutTarget, positionedPath, type PositionTarget } from '../path/straightEdits';
import { type NodePosition, removableLine, reposition } from '../path/straightNodes';
import { remapElement } from '../transform/coords';
import { getBBox } from '../utils/getBBox';
import rectsIntersect from '../utils/rectsIntersect';
import { placementAttributes, renderedLocalMatrix } from '../utils/renderedLocalMatrix';

const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');

let svgEditor: ISVGEditor;
let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgEditor = globalSVG.Editor;
});

const { svgedit } = window;
const { NS } = svgedit;

// Assign ts module to legacy svgedit.path
svgedit.path.ChangeElementCommand = history.ChangeElementCommand;
svgedit.path.SegmentControlPoint = SegmentControlPoint;
svgedit.path.Segment = Segment;
svgedit.path.PathNodePoint = PathNodePoint;
svgedit.path.Path = Path;

// Functions relating to editing path elements
let subpath = false;
let currentPath: Element | null = null;
let newPoint: [number, number] | null = null;
let firstCtrl: [number, number] | null = null;
let previousMode: CanvasMouseMode = 'select';
let modeOnMouseDown = '';
let hasMoved = false;
let hasCreatedPoint = false;
let penOrigin: null | PenEndpoint = null;
let drawnPath: ISVGPathElement | null = null;
const removedAnchors: ISVGPathSeg[] = [];
// Use the exact disposers from shortcuts.on. shortcuts.off compares lower-cased keys
// and left a second Escape handler active after each drawing.
let stopPenShortcuts: (() => void) | null = null;

const stopPenHistory = (): void => {
  stopPenShortcuts?.();
  stopPenShortcuts = null;
  removedAnchors.length = 0;

  if (usePenHistory.getState().draft) usePenHistory.setState({ draft: null });
};

const wrapPrecision = (data: number[]) => data.map((d) => d.toFixed(5));

// This function converts a polyline (created by the fh_path tool) into
// a path element and coverts every three line segments into a single bezier
// curve in an attempt to smooth out the free-hand
const smoothPolylineIntoPath = (element: SVGPolylineElement) => {
  let i;
  const { points } = element;
  const N = points.numberOfItems;

  if (N >= 4) {
    // loop through every 3 points and convert to a cubic bezier curve segment
    //
    // NOTE: this is cheating, it means that every 3 points has the potential to
    // be a corner instead of treating each point in an equal manner. In general,
    // this technique does not look that good.
    //
    // I am open to better ideas!
    //
    // Reading:
    // - http://www.efg2.com/Lab/Graphics/Jean-YvesQueinecBezierCurves.htm
    // - http://www.codeproject.com/KB/graphics/BezierSpline.aspx?msg=2956963
    // - http://www.ian-ko.com/ET_GeoWizards/UserGuide/smooth.htm
    // - http://www.cs.mtu.edu/~shene/COURSES/cs3621/NOTES/spline/Bezier/bezier-der.html
    let cursorPosition = points.getItem(0);
    let prevCtlPt: DOMPoint | null = null;
    let d: any = [];

    d.push(['M', cursorPosition.x.toFixed(5), ',', cursorPosition.y.toFixed(5), ' C'].join(''));
    for (i = 1; i <= N - 4; i += 3) {
      let ct1 = points.getItem(i);
      const ct2 = points.getItem(i + 1);
      const end = points.getItem(i + 2);

      // if the previous segment had a control point, we want to smooth out
      // the control points on both sides
      if (prevCtlPt) {
        const newPoints = svgedit.path.smoothControlPoints(prevCtlPt, ct1, cursorPosition);

        if (newPoints && newPoints.length === 2) {
          const prevArr = d[d.length - 1].split(',');

          prevArr[2] = newPoints[0].x;
          prevArr[3] = newPoints[0].y;
          d[d.length - 1] = prevArr.join(',');
          [, ct1] = newPoints;
        }
      }

      d.push(wrapPrecision([ct1.x, ct1.y, ct2.x, ct2.y, end.x, end.y]).join(','));

      cursorPosition = end;
      prevCtlPt = ct2;
    }
    // handle remaining line segments
    d.push('L');
    while (i < N) {
      const pt = points.getItem(i);

      d.push(wrapPrecision([pt.x, pt.y]).join(','));
      i += 1;
    }
    d = d.join(' ');

    // create new path element
    return svgCanvas.addSvgElementFromJson({
      attr: {
        d,
        fill: 'none',
        id: svgCanvas.getId(),
      },
      curStyles: true,
      element: 'path',
    });
    // No need to call "changed", as this is already done under mouseUp
  }

  return element;
};

const getSourceSegmentAt = (path: Path, x: number, y: number) => {
  const previousProject = paper.project;
  const project = new paper.Project(document.createElement('canvas'));

  try {
    const outline = new paper.CompoundPath({ insert: false, pathData: path.geometry.getAttribute('d') });
    const point = path.imatrix ? svgedit.math.transformPoint(x, y, path.imatrix) : { x, y };
    const location = outline.getNearestLocation(new paper.Point(point.x, point.y));

    if (!location) return null;

    const subpath = location.path.parent instanceof paper.CompoundPath ? location.path.index : 0;
    let currentSubpath = -1;
    let curveIndex = location.curve.index;

    for (const segment of path.segs) {
      if (segment.type === 2) currentSubpath += 1;

      if (currentSubpath !== subpath || !segment.startPoint) continue;

      // Paper represents one SVG arc with one or more cubic spans.
      let count = 1;

      if (segment.type === 10) {
        const start = segment.startPoint;
        const arc = new paper.Path({
          insert: false,
          pathData: `M${start.x} ${start.y}${segment.item._asPathString()}`,
        });

        count = arc.curves.length;
      }

      if (curveIndex < count) {
        const fraction =
          segment.type === 4 ? location.curveOffset / location.curve.length : (curveIndex + location.time) / count;

        return { fraction, segment };
      }

      curveIndex -= count;
    }

    return null;
  } finally {
    project.remove();
    previousProject?.activate();
  }
};

export const finishPath = (toEditMode = true, target: null | PenEndpoint = null) => {
  const origin = penOrigin;
  const zoom = workareaManager.zoomRatio;
  const outgoing = firstCtrl && { x: firstCtrl[0] / zoom, y: firstCtrl[1] / zoom };

  penOrigin = null;
  resetPenTargets();
  autoAlign.clearAlignLines();
  stopPenHistory();

  if (!drawnPath) {
    const pathPointGripContainer = document.getElementById('pathpointgrip_container');

    if (pathPointGripContainer) pathPointGripContainer.remove();

    return;
  }

  // Other operations can advance the drawing's id counter, or replace the document altogether.
  const element = drawnPath;

  drawnPath = null;
  firstCtrl = null;
  newPoint = null;
  svgCanvas.unsafeAccess.setStarted(false);
  svgedit.path.removePath(element.id);
  document.getElementById('path_stretch_line')?.remove();
  document.getElementById('pathpointgrip_container')?.remove();

  if (!element.isConnected || (!target && element.pathSegList.numberOfItems < 2)) {
    element.remove();
    setMouseMode(previousMode);

    return;
  }

  if (origin || target) {
    element.remove();

    const result = commitPenExtension(element, origin, target, outgoing);

    if (!result) return;

    svgedit.path.removePath(result.element.id);
    svgCanvas.addCommandToHistory(result.command);

    if (toEditMode) svgCanvas.pathActions.toEditMode(result.element);

    svgCanvas.call('changed', [result.element]);

    return;
  }

  element.setAttribute('opacity', String(svgCanvas.getCurrentShape().opacity));
  element.setAttribute('style', 'pointer-events:inherit');
  svgCanvas.cleanupElement(element);
  svgCanvas.addCommandToHistory(new history.InsertElementCommand(element));

  if (toEditMode) svgCanvas.pathActions.toEditMode(element);

  svgCanvas.call('changed', [element]);
};

const toEditMode = (element: Element): void => {
  // licensed artwork: reshaping its nodes would make a derivative the license does not cover, the
  // same reason exports leave it out
  if (isNounProjectElement(element)) {
    MessageCaller.openMessage({
      content: i18n.lang.beambox.right_panel.object_panel.actions_panel.disabled_by_noun_project,
      level: MessageLevel.INFO,
    });

    return;
  }

  const isContinuousDrawing = useGlobalPreferenceStore.getState()['continuous_drawing'];

  // Changing tools also cleans up the previous pen gesture. Only then install the new grips.
  if (getMouseMode() !== 'pathedit') previousMode = isContinuousDrawing ? getMouseMode() : 'select';

  setMouseMode('pathedit');
  svgedit.path.path = svgedit.path.getPath(element);
  selectionManager.clearSelection();
  svgedit.path.path.show(true).update();
  svgedit.path.path.oldbbox = getBBox(svgedit.path.path.elem, { ignoreTransform: true });
  $(svgedit.path.path.elem).attr('cursor', 'copy'); // Set path cursor type
  subpath = false;
};

// A trace can have over 100,000 anchors. Drop the overlay and its cached
// segment graph together instead of hiding every grip and retaining them.
const releaseNodeEdit = (path: Path): void => {
  path.denseGrips?.dispose();
  document.getElementById('pathpointgrip_container')?.remove();
  path.elem.removeAttribute('cursor');
  svgedit.path.removePath(path.elem.id);
  svgedit.path.path = null;
};

const discardNodeEdit = (): void => {
  if (svgedit.path.path) releaseNodeEdit(svgedit.path.path);

  if (getMouseMode() === 'pathedit') {
    setMouseMode('select');
    svgEditor.updateContextPanel();
    RightPanelController.updatePathEditPanel();
  }
};

// recalcRotatedPath replaces transform item 0 and assumes the original bounds
// centre was the pivot. Off-centre pivots and mixed transforms must stay intact.
const canRecenterRotation = (elem: SVGPathElement, bounds: ReturnType<typeof getBBox>): boolean => {
  const list = svgedit.transformlist.getTransformList(elem);

  if (!bounds || list?.numberOfItems !== 1 || !svgedit.utilities.getRotationAngle(elem)) return false;

  const { a, b, c, d, e, f } = list.getItem(0).matrix;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;

  // A pure rotation leaves its centre fixed. Allow for SVG matrix rounding.
  return Math.hypot(a * x + c * y + e - x, b * x + d * y + f - y) < 0.001;
};

const toSelectMode = (elem?: EventTarget | null): void => {
  if (!svgedit.path.path?.elem.isConnected) {
    discardNodeEdit();

    return;
  }

  const path: Path & { oldbbox: ReturnType<typeof getBBox> } = svgedit.path.path;
  const selPath = elem === path.elem;

  setMouseMode(previousMode);
  path.saveSegmentControlPointInfo();
  path.saveNodeTypeInfo();
  currentPath = null;
  selectionManager.clearSelection();

  if (path.matrix && path.geometry === path.elem && canRecenterRotation(path.elem, path.oldbbox)) {
    svgedit.path.recalcRotatedPath();
  }

  releaseNodeEdit(path);

  if (selPath) {
    const parent = path.elem.parentElement;

    selectionManager.selectOnly(
      [parent instanceof SVGElement && parent.hasAttribute('data-textpath-g') ? parent : path.elem],
      true,
    );
  }

  svgEditor.updateContextPanel();
  RightPanelController.updatePathEditPanel();
};

const penTarget = (x: number, y: number) => {
  if (subpath || newPoint) return null;

  return findPenTarget(x, y, workareaManager.zoomRatio, drawnPath, penOrigin);
};

const stretchLine = () => {
  let stretchy = svgedit.utilities.getElem('path_stretch_line');

  if (!stretchy) {
    stretchy = document.createElementNS(NS.SVG, 'path');
    svgedit.utilities.assignAttributes(stretchy, {
      fill: 'none',
      id: 'path_stretch_line',
      stroke: SELECTION_COLOR,
      'stroke-width': '0.5',
    });
    stretchy = svgedit.utilities.getElem('selectorParentGroup').appendChild(stretchy);
  }

  stretchy.setAttribute('display', 'inline');

  return stretchy;
};

const stepPen = (redo: boolean) => {
  if (!drawnPath?.isConnected || newPoint) return;

  const segments = drawnPath.pathSegList;
  const count = segments.numberOfItems;

  if (redo) {
    const segment = removedAnchors.pop();

    if (!segment) return;

    segments.appendItem(segment);
  } else {
    // An existing endpoint belongs to the original object, outside the draft's undo scope.
    if (count <= (penOrigin ? 1 : 0)) return;

    removedAnchors.push(segments.getItem(count - 1).clone());
    segments.removeItem(count - 1);
  }

  resetPenTargets();
  autoAlign.clearAlignLines();
  document.getElementById('pathpointgrip_container')?.remove();
  document.getElementById('path_stretch_line')?.remove();

  if (autoAlign.isEnabled()) autoAlign.collectAlignPoints();

  const zoom = workareaManager.zoomRatio;
  const offset = subpath ? svgedit.path.path.segs.length : 0;

  for (let i = 0; i < segments.numberOfItems; i++) {
    const { x, y } = segments.getItem(i);

    svgedit.path.addDrawingPoint(i + offset, x * zoom, y * zoom, x, y);

    if (autoAlign.isEnabled()) autoAlign.addAlignPoint(x, y);

    if (i === segments.numberOfItems - 1) {
      stretchLine().setAttribute('d', ['M', x * zoom, y * zoom, x * zoom, y * zoom].join(' '));
    }
  }

  svgCanvas.unsafeAccess.setStarted(segments.numberOfItems > 0);
  publishPenHistory();
};

const publishPenHistory = () => {
  if (!drawnPath) return;

  const canUndo = drawnPath.pathSegList.numberOfItems > (penOrigin ? 1 : 0);
  const canRedo = removedAnchors.length > 0;
  const { draft } = usePenHistory.getState();

  if (draft?.canUndo === canUndo && draft.canRedo === canRedo) return;

  usePenHistory.setState({ draft: { canRedo, canUndo, redo: () => stepPen(true), undo: () => stepPen(false) } });
};

const beginPen = (x: number, y: number, origin: null | PenEndpoint) => {
  const isContinuousDrawing = useGlobalPreferenceStore.getState()['continuous_drawing'];
  const mouseX = x * workareaManager.zoomRatio;
  const mouseY = y * workareaManager.zoomRatio;
  const stretchy = stretchLine();

  penOrigin = origin;
  previousMode = isContinuousDrawing ? 'path' : 'select';
  modeOnMouseDown = 'path';

  const d = `M${x},${y} `;

  drawnPath = svgCanvas.addSvgElementFromJson<ISVGPathElement>({
    attr: {
      d,
      fill: 'none',
      id: svgCanvas.getNextId(),
      opacity: svgCanvas.getCurrentShape().opacity / 2,
      'stroke-width': 1,
    },
    curStyles: true,
    element: 'path',
  });

  updateElementColor(drawnPath);
  // set stretchy line to first point
  stretchy.setAttribute('d', ['M', ...wrapPrecision([mouseX, mouseY, mouseX, mouseY])].join(' '));

  const index = subpath ? svgedit.path.path.segs.length : 0;

  svgedit.path.addDrawingPoint(index, mouseX, mouseY, x, y);
  stopPenHistory();

  const stopFinish = shortcuts.on(['Escape', 'Enter'], () => finishPath(!isContinuousDrawing));
  const stopDelete = shortcuts.on(['Backspace', 'Delete'], () => stepPen(false), { isBlocking: true });

  stopPenShortcuts = () => {
    stopFinish();
    stopDelete();
  };
  publishPenHistory();
};

const selectedEndpoint = (): null | PenEndpoint => {
  const path: ISVGPath | null = svgedit.path.path;

  if (!path || path.selectedControlPoint || path.selected_pts.length !== 1) return null;

  return endpointsOf(path.elem).find((end) => end.index === path.selected_pts[0]) ?? null;
};

const extendPath = () => {
  const endpoint = selectedEndpoint();

  if (!endpoint) return;

  toSelectMode();
  setMouseMode('path');
  beginPen(endpoint.x, endpoint.y, endpoint);
  svgCanvas.unsafeAccess.setStarted(true);
};

const mouseDown = (evt: MouseEvent, mouseTarget: SVGElement, startX: number, startY: number) => {
  const currentMode = getMouseMode();
  const currentZoom = workareaManager.zoomRatio;

  autoAlign.clearAlignLines();

  let x = startX / currentZoom;
  let y = startY / currentZoom;
  let mouseX = startX;
  let mouseY = startY;

  modeOnMouseDown = currentMode;

  if (currentMode === 'path') {
    const isContinuousDrawing = useGlobalPreferenceStore.getState()['continuous_drawing'];

    // A new click after undoing every point starts a new draft and drops the redo branch.
    if (drawnPath?.pathSegList.numberOfItems === 0) clear();

    const hit = penTarget(x, y);

    if (hit) {
      x = hit.x;
      y = hit.y;
      mouseX = x * currentZoom;
      mouseY = y * currentZoom;
      resetPenTargets();

      if (drawnPath) {
        finishPath(!isContinuousDrawing, hit);

        return null;
      }
    }

    newPoint = [x, y];

    if (autoAlign.isEnabled()) autoAlign.addAlignPoint(x, y);

    if (!drawnPath) {
      beginPen(x, y, hit);
    } else {
      const stretchy = stretchLine();
      let index;

      // determine if we clicked on an existing point
      const segments = drawnPath.pathSegList;
      let i = segments.numberOfItems;
      const FUZZ = 6 / currentZoom;
      let clickOnPoint = false;

      while (i) {
        i -= 1;

        const item = segments.getItem(i);
        const px = item.x;
        const py = item.y;

        // found a matching point
        if (x >= px - FUZZ && x <= px + FUZZ && y >= py - FUZZ && y <= py + FUZZ) {
          clickOnPoint = true;
          break;
        }
      }

      // get path element that we are in the process of creating
      const newpath = drawnPath;

      svgedit.path.removePath(newpath.id);

      const len = segments.numberOfItems;
      // A tap may arrive without a hover event. Use the anchor's outgoing
      // handle, not the last pointer position stored on the preview overlay.
      const appendTo = (endX: number, endY: number) => {
        const last = segments.getItem(len - 1);
        const handle =
          last.pathSegType === 6
            ? [2 * last.x - last.x2, 2 * last.y - last.y2]
            : len === 1 && firstCtrl && [firstCtrl[0] / currentZoom, firstCtrl[1] / currentZoom];

        const segment = handle
          ? newpath.createSVGPathSegCurvetoCubicAbs(endX, endY, handle[0], handle[1], endX, endY)
          : newpath.createSVGPathSegLinetoAbs(endX, endY);

        segments.appendItem(segment);
      };

      // if we clicked on an existing point, then we are done this path, commit it
      // (i, i+1) are the x,y that were clicked on
      if (clickOnPoint) {
        // if clicked on any other point but the first OR
        // the first point was clicked on and there are less than 3 points
        // then leave the path open
        // otherwise, close the path
        if (!penOrigin && i === 0 && len >= 2) {
          // Create end segment
          const absX = segments.getItem(0).x;
          const absY = segments.getItem(0).y;

          appendTo(absX, absY);
          segments.appendItem(drawnPath.createSVGPathSegClosePath());
        } else if (!penOrigin && len < 2) {
          return false;
        }

        finishPath(!isContinuousDrawing);

        if (subpath) {
          if (svgedit.path.path.matrix) {
            remapElement(newpath, {}, svgedit.path.path.matrix.inverse());
          }

          const newD = newpath.getAttribute('d') ?? '';
          const origD = $(svgedit.path.path.elem).attr('d') ?? '';

          $(svgedit.path.path.elem).attr('d', origD + newD);
          $(newpath).remove();

          if (svgedit.path.path.matrix) {
            svgedit.path.recalcRotatedPath();
          }

          svgedit.path.path.init();
          toEditMode(svgedit.path.path.elem);
          svgedit.path.path.selectPt();

          return false;
        }
      } else {
        // else, create a new point, update path element
        // Checks if current target or parents are #svgcontent
        if (!$.contains(svgCanvas.getContainer(), svgCanvas.getMouseTarget(evt))) {
          // Clicked outside canvas, so don't make point
          console.log('Clicked outside canvas');

          return false;
        }

        const num = drawnPath.pathSegList.numberOfItems;
        const last = drawnPath.pathSegList.getItem(num - 1);
        const lastx = last.x;
        const lasty = last.y;

        if (evt.shiftKey) {
          const xya = svgedit.math.snapToAngle(lastx, lasty, x, y, Math.PI / 4);

          x = xya.x;
          y = xya.y;
          mouseX = x * currentZoom;
          mouseY = y * currentZoom;
        }

        newPoint = [x, y];
        appendTo(x, y);
        removedAnchors.length = 0;
        publishPenHistory();

        // set stretchy line to latest point
        stretchy.setAttribute('d', ['M', mouseX, mouseY, mouseX, mouseY].join(' '));
        index = num;

        if (subpath) {
          index += svgedit.path.path.segs.length;
        }

        svgedit.path.addDrawingPoint(index, mouseX, mouseY, x, y);
      }
      // keep = true;
    }
  } else if (currentMode === 'pathedit') {
    // TODO: Make sure currentPath isn't null at this point
    const selectedPath: Path = svgedit.path.path;

    if (!svgedit.path.path) return null;

    selectedPath.storeD();

    const { id } = evt.target as SVGElement;
    // A tap can land on a node that has no DOM grip yet. Test the unsnapped pointer.
    const hitPoint = !id.startsWith('ctrlpointgrip_') && selectedPath.denseGrips?.hit(evt);
    const pointIndex = hitPoint
      ? hitPoint.index
      : id.startsWith('pathpointgrip_')
        ? Number.parseInt(id.slice(14), 10)
        : -1;

    selectedPath.selectedPointIndex = -1;

    if (pointIndex >= 0) {
      selectedPath.selectedPointIndex = pointIndex;
      selectedPath.dragging = [startX, startY];

      const point = selectedPath.nodePoints[pointIndex];

      if (!evt.shiftKey) {
        // if not selected: select this point only
        if (!point.isSelected || selectedPath.selectedControlPoint) {
          selectedPath.clearSelection();
          selectedPath.addPtsToSelection(pointIndex);
        }
      } else if (point.isSelected && !selectedPath.selectedControlPoint) {
        selectedPath.removePtFromSelection(pointIndex);
      } else {
        selectedPath.addPtsToSelection(pointIndex);
      }

      svgEditor.updateContextPanel();
    } else if (id.startsWith('ctrlpointgrip_')) {
      svgedit.path.path.dragging = [startX, startY];

      const parts = id.split('_')[1].split('c');

      svgedit.path.path.selectCtrlPoint(parts[0], parts[1]);
      svgEditor.updateContextPanel();
    }

    // Clicked on the path
    // TODO: handle sensor area
    if (!selectedPath.dragging && id === selectedPath.elem.id) {
      const hit = getSourceSegmentAt(selectedPath, x, y);

      if (!hit?.segment.startPoint) return null;

      const nodeIndex = hit.segment.startPoint.index + 1;

      selectedPath.addSeg(hit.segment.index, 1 - hit.fraction);
      selectedPath.init().addPtsToSelection([nodeIndex]);
      selectedPath.endChanges('Add path node');
      selectedPath.show(true).update();
      hasCreatedPoint = true;

      return null;
    }

    // Start selection box
    if (!selectedPath.dragging) {
      const rubberBox = svgCanvas.getRubberBox();

      if (rubberBox == null) {
        const selectorManager = selector.getSelectorManager();

        svgCanvas.unsafeAccess.setRubberBox(selectorManager.getRubberBandBox());
      }

      svgedit.utilities.assignAttributes(
        rubberBox,
        {
          display: 'inline',
          height: 0,
          width: 0,
          x: startX * currentZoom,
          y: startY * currentZoom,
        },
        100,
      );
    }
  }

  return { x: mouseX, y: mouseY };
};

const mouseMove = (mouseX: number, mouseY: number) => {
  const currentZoom = workareaManager.zoomRatio;
  const selectedPath: Path = svgedit.path.path;

  hasMoved = true;

  if (modeOnMouseDown === 'path') {
    if (!drawnPath) {
      return;
    }

    const segments = drawnPath.pathSegList;
    const index = segments.numberOfItems - 1;

    if (index < 0) return;

    if (newPoint) {
      const ptX = newPoint[0];
      const ptY = newPoint[1];

      // set curve
      const curX = mouseX / currentZoom;
      const curY = mouseY / currentZoom;
      const altX = ptX + (ptX - curX);
      const altY = ptY + (ptY - curY);

      // Set control points
      const pointGrip1 = svgedit.path.addDrawingCtrlGrip('1c1');
      const pointGrip2 = svgedit.path.addDrawingCtrlGrip('0c2');

      // dragging pointGrip1
      pointGrip1.setAttribute('cx', mouseX);
      pointGrip1.setAttribute('cy', mouseY);
      pointGrip1.setAttribute('data-x', curX);
      pointGrip1.setAttribute('data-y', curY);
      pointGrip1.setAttribute('display', 'inline');

      pointGrip2.setAttribute('cx', altX * currentZoom);
      pointGrip2.setAttribute('cy', altY * currentZoom);
      pointGrip2.setAttribute('data-x', altX);
      pointGrip2.setAttribute('data-y', altY);
      pointGrip2.setAttribute('display', 'inline');

      const ctrlLine = svgedit.path.getCtrlLine(1);

      svgedit.utilities.assignAttributes(ctrlLine, {
        'data-x1': curX,
        'data-x2': altX,
        'data-y1': curY,
        'data-y2': altY,
        display: 'inline',
        x1: mouseX,
        x2: altX * currentZoom,
        y1: mouseY,
        y2: altY * currentZoom,
      });

      if (index === 0) {
        firstCtrl = [mouseX, mouseY];
      } else {
        const last = segments.getItem(index - 1);
        let lastX = last.x;
        let lastY = last.y;

        if (last.pathSegType === 6) {
          lastX += lastX - last.x2;
          lastY += lastY - last.y2;
        } else if (firstCtrl) {
          lastX = firstCtrl[0] / currentZoom;
          lastY = firstCtrl[1] / currentZoom;
        }

        svgedit.path.replacePathSeg(6, index, [ptX, ptY, lastX, lastY, altX, altY], drawnPath);
      }
    } else {
      const stretchy = svgedit.utilities.getElem('path_stretch_line');

      if (stretchy) {
        const prev = segments.getItem(index);

        if (prev.pathSegType === 6) {
          const prevX = prev.x + (prev.x - prev.x2);
          const prevY = prev.y + (prev.y - prev.y2);

          svgedit.path.replacePathSeg(
            6,
            1,
            [mouseX, mouseY, prevX * currentZoom, prevY * currentZoom, mouseX, mouseY],
            stretchy,
          );
        } else if (firstCtrl) {
          svgedit.path.replacePathSeg(6, 1, [mouseX, mouseY, firstCtrl[0], firstCtrl[1], mouseX, mouseY], stretchy);
        } else {
          svgedit.path.replacePathSeg(4, 1, [mouseX, mouseY], stretchy);
        }
      }
    }

    return;
  }

  if (hasCreatedPoint) {
    // has created a node point
  } else if (selectedPath?.dragging) {
    // if we are dragging a point, let's move it
    const pt = svgedit.path.getPointFromGrip(
      {
        x: selectedPath.dragging[0],
        y: selectedPath.dragging[1],
      },
      selectedPath,
    );
    const mpt = svgedit.path.getPointFromGrip({ x: mouseX, y: mouseY }, selectedPath);
    const diffX = mpt.x - pt.x;
    const diffY = mpt.y - pt.y;

    selectedPath.dragging = [mouseX, mouseY];

    if (selectedPath.selectedControlPoint) {
      selectedPath.moveCtrl(diffX, diffY);
    } else {
      selectedPath.movePts(diffX, diffY);
    }
  } else {
    // select multiple points
    const selectedPoints: number[] = [];
    const rbb = svgCanvas.getRubberBox().getBBox();

    selectedPath.segs.forEach((seg) => {
      if (!seg.endPoint || (!seg.next && !seg.prev)) {
        return;
      }

      const pt = svgedit.path.getGripPt(seg);
      const ptBb = {
        height: 0,
        width: 0,
        x: pt.x,
        y: pt.y,
      };

      const intersected = rectsIntersect(rbb, ptBb);

      if (selectedPath.denseGrips) {
        if (seg.endPoint.isSelected !== intersected || seg.endPoint.elem) {
          seg.endPoint.setSelected(intersected);
        }
      } else {
        seg.select(intersected);
      }

      // Note that addPtsToSelection is not being run
      if (intersected) {
        selectedPoints.push(seg.endPoint.index);
      }
    });
    selectedPath.selected_pts = selectedPoints;

    if (selectedPath.denseGrips) {
      selectedPath.selectedControlPoint = undefined;

      selectedPath.denseGrips.refresh();
    }
  }
};

const mouseUp = (evt: MouseEvent, element?: SVGElement) => {
  const rubberBox = svgCanvas.getRubberBox();

  // Create mode
  if (modeOnMouseDown === 'path') {
    newPoint = null;

    if (!drawnPath) {
      svgCanvas.unsafeAccess.setStarted(false);
      firstCtrl = null;

      // finishPath already inserted the element. The canvas would insert it again on mouseup.
      return { element: null, keep: true };
    }

    return {
      element,
      keep: true,
    };
  }

  // Edit mode
  const selectedPath: ISVGPath = svgedit.path.path;

  if (hasCreatedPoint) {
    hasCreatedPoint = false;
  } else if (selectedPath.dragging) {
    selectedPath.dragging = false;
    selectedPath.dragctrl = false;
    selectedPath.update();

    if (hasMoved) {
      selectedPath.endChanges('Move path point(s)');
    } else if (!evt.shiftKey) {
      const pointIndex = selectedPath.selectedPointIndex;

      if (pointIndex >= 0) {
        // The target may have changed as a sampled grip was revealed.
        selectedPath.clearSelection();
        selectedPath.addPtsToSelection(pointIndex);
        RightPanelController.updatePathEditPanel();
      }
    }
  } else if (rubberBox && rubberBox.getAttribute('display') !== 'none') {
    // Done with multi-node-select
    rubberBox.setAttribute('display', 'none');

    if (!isMobile() && Number(rubberBox.getAttribute('width')) <= 2 && Number(rubberBox.getAttribute('height')) <= 2) {
      toSelectMode(evt.target);
    } else {
      svgEditor.updateContextPanel();
    }
  } else {
    // else, move back to select mode
    toSelectMode(evt.target);
  }

  hasMoved = false;

  return null;
};

const deletePathNode = () => {
  svgedit.path.path.storeD();

  const selPts = svgedit.path.path.selected_pts;
  let i = selPts.length;

  while (i) {
    i -= 1;

    const pt = selPts[i];

    svgedit.path.path.deleteSeg(pt);
  }

  // Cleanup
  const cleanup = () => {
    const segList = svgedit.path.path.geometry.pathSegList;
    let len = segList.numberOfItems;

    const remItems = (pos: number, count: number) => {
      let it = count;

      while (it) {
        it -= 1;
        segList.removeItem(pos);
      }
    };

    if (len <= 1) {
      return true;
    }

    while (len) {
      len -= 1;

      const item = segList.getItem(len);

      if (item.pathSegType === 1) {
        const prev = segList.getItem(len - 1);
        const nprev = segList.getItem(len - 2);

        if (prev.pathSegType === 2) {
          remItems(len - 1, 2);
          cleanup();
          break;
        } else if (nprev.pathSegType === 2) {
          remItems(len - 2, 3);
          cleanup();
          break;
        }
      } else if (item.pathSegType === 2) {
        if (len > 0) {
          const prevType = segList.getItem(len - 1).pathSegType;

          // Path has M M
          if (prevType === 2) {
            remItems(len - 1, 1);
            cleanup();
            break;
            // Entire path ends with Z M
          } else if (prevType === 1 && segList.numberOfItems - 1 === len) {
            remItems(len, 1);
            cleanup();
            break;
          }
        }
      }
    }

    return false;
  };

  cleanup();

  // Completely delete a path with 1 or 0 segments
  if (svgedit.path.path.geometry.pathSegList.numberOfItems <= 1) {
    toSelectMode(svgedit.path.path.elem);
    svgCanvas.deleteSelectedElements();

    return;
  }

  svgedit.path.path.init();
  svgedit.path.path.clearSelection();

  // TODO: Find right way to select point now
  // path.selectPt(sel_pt);
  svgedit.path.path.endChanges('Delete path node(s)');
};

const select = (target: Element): void => {
  if (currentPath === target) {
    toEditMode(target);
    setMouseMode('pathedit');
  } else {
    // going into pathedit mode
    currentPath = target;
  }
};

const reorient = (selectedElements: SVGElement[]): void => {
  const elem = selectedElements[0];

  if (!elem) {
    return;
  }

  const angle = svgedit.utilities.getRotationAngle(elem);

  if (angle === 0) {
    return;
  }

  const batchCmd = new history.BatchCommand('Reorient path');
  const changes = {
    [cornerAttribute]: elem.getAttribute(cornerAttribute),
    d: elem.getAttribute('d'),
    transform: elem.getAttribute('transform'),
  };

  selectionManager.clearSelection();
  resetOrientation(elem);
  batchCmd.addSubCommand(new history.ChangeElementCommand(elem, changes));

  svgCanvas.addCommandToHistory(batchCmd);

  // Set matrix to null
  svgedit.path.getPath(elem).show(false).matrix = null;

  svgCanvas.clear();

  selectionManager.addToSelection([elem], true);
  svgCanvas.call('changed', selectedElements);
};

export const clear = () => {
  resetPenTargets();
  penOrigin = null;
  currentPath = null;
  hasMoved = false;
  hasCreatedPoint = false;

  if (drawnPath) {
    document.getElementById('path_stretch_line')?.remove();
    document.getElementById('pathpointgrip_container')?.remove();
    drawnPath.remove();
    drawnPath = null;
    stopPenHistory();
    firstCtrl = null;
    newPoint = null;
    svgCanvas.unsafeAccess.setStarted(false);
  }

  if (getMouseMode() === 'pathedit') {
    toSelectMode(svgedit.path.path?.elem);
  } else if (svgedit.path.path && !subpath) {
    discardNodeEdit();
  }

  autoAlign.clearAlignLines();
};

// Installing a new document can still roll back until history publishes the swap. Keep the old
// edit intact until then and never hand a detached element back to the selection manager.
useHistoryStore.subscribe(() => {
  resetPenTargets();

  if ((drawnPath && !drawnPath.isConnected) || (svgedit.path.path && !svgedit.path.path.elem.isConnected)) clear();
});

const resetOrientation = (path: null | SVGElement) => {
  if (path == null || path.nodeName !== 'path') return;

  const tlist = svgedit.transformlist.getTransformList(path);
  const m = svgedit.math.transformListToTransform(tlist).matrix;

  tlist.clear();
  path.removeAttribute('transform');

  if (remapCorners(path, m)) {
    svgCanvas.reorientGrads(path, m);

    return;
  }

  const segList = (path as ISVGPathElement).pathSegList;

  // Opera/win/non-EN throws an error here.
  // TODO: Find out why!
  // Presumed fixed in Opera 10.5, so commented out for now

  const len = segList.numberOfItems;

  for (let i = 0; i < len; i += 1) {
    const seg = segList.getItem(i);
    const type = seg.pathSegType;

    if (type !== 1) {
      const pts: number[] = [];

      for (const suffix of ['', '1', '2'] as const) {
        const x = seg[`x${suffix}`];
        const y = seg[`y${suffix}`];

        if (x !== undefined && y !== undefined) {
          const pt = svgedit.math.transformPoint(x, y, m);

          pts.splice(pts.length, 0, pt.x, pt.y);
        }
      }
      svgedit.path.replacePathSeg(type, i, pts, path);
    }
  }

  svgCanvas.reorientGrads(path, m);
};

const zoomChange = (oldZoom: number, newZoom: number) => {
  resetPenTargets();

  const currentMode = getMouseMode();

  if (currentMode === 'pathedit') {
    svgedit.path.path.update();
  } else if (currentMode === 'path') {
    if (drawnPath) {
      if (firstCtrl) firstCtrl = [(firstCtrl[0] * newZoom) / oldZoom, (firstCtrl[1] * newZoom) / oldZoom];

      svgedit.path.updateDrawingPoints();
      svgedit.path.updateControlLines();

      const stretchy: any = document.getElementById('path_stretch_line');

      if (stretchy) {
        const segments = stretchy.pathSegList;
        const seg0 = segments.getItem(0);
        const seg1 = segments.getItem(1);
        const zoomRatio = newZoom / oldZoom;

        svgedit.path.replacePathSeg(2, 0, [seg0.x * zoomRatio, seg0.y * zoomRatio], stretchy);

        if (seg1.pathSegType === 6) {
          svgedit.path.replacePathSeg(
            6,
            1,
            [
              seg1.x * zoomRatio,
              seg1.y * zoomRatio,
              seg1.x1 * zoomRatio,
              seg1.y1 * zoomRatio,
              seg1.x2 * zoomRatio,
              seg1.y2 * zoomRatio,
            ],
            stretchy,
          );
        } else {
          svgedit.path.replacePathSeg(4, 1, [seg1.x * zoomRatio, seg1.y * zoomRatio], stretchy);
        }
      }
    }
  }
};

const getNodePoint = () => {
  const selPt = svgedit.path.path.selected_pts.length ? svgedit.path.path.selected_pts[0] : 1;

  const seg = svgedit.path.path.segs[selPt];

  return {
    type: seg.type,
    x: seg.item.x,
    y: seg.item.y,
  };
};

const linkControlPoints = (linkPoints: boolean) => {
  svgedit.path.setLinkControlPoints(linkPoints);
};

const clonePathNode = () => {
  const selectedPath: ISVGPath = svgedit.path.path;

  selectedPath.storeD();

  const selPts = selectedPath.selected_pts;

  let i = selPts.length;
  const indices: number[] = [];

  while (i) {
    i -= 1;

    const pt = selPts[i];

    selectedPath.addSeg(pt, 0.5);

    indices.push(pt + i);
    indices.push(pt + i + 1);
  }
  selectedPath.init().addPtsToSelection(indices);

  selectedPath.endChanges('Clone path node(s)');
};

const addSubPath = (on: boolean) => {
  if (on) {
    // Internally we go into "path" mode, but in the UI it will
    // still appear as if in "pathedit" mode.
    setMouseMode('path');
    subpath = true;
  } else {
    clear();
    toEditMode(svgedit.path.path.elem);
  }
};

const moveNode = (attr: string, newValue: number): void => {
  const selPts = svgedit.path.path.selected_pts;

  if (!selPts.length) {
    return;
  }

  svgedit.path.path.storeD();

  // Get first selected point
  const path: Path = svgedit.path.path;
  const node = path.nodePoints[selPts[0]];

  if (attr !== 'x' && attr !== 'y') return;

  path.movePts(attr === 'x' ? newValue - node.x : 0, attr === 'y' ? newValue - node.y : 0);
  svgedit.path.path.endChanges('Move path point');
};

export const fixEnd = (elem: SVGPathElement): void => {
  // Adds an extra segment if the last seg before a Z doesn't end
  // at its M point
  // M0,0 L0,100 L100,100 z
  let lastM: ISVGPathSeg | undefined;
  const path = elem as ISVGPathElement;
  const segments = path.pathSegList;
  const newList: ISVGPathSeg[] = [];

  for (let i = 0; i < segments.numberOfItems; i += 1) {
    const seg = segments.getItem(i);

    if (seg.pathSegType === 2) {
      lastM = seg;
    }

    if (seg.pathSegType === 1 && i > 0 && lastM) {
      const prev = segments.getItem(i - 1);

      if (prev.x !== lastM.x || prev.y !== lastM.y) {
        // Add an L segment here
        // This is a memory-efficient method, but very slow
        // svgedit.path.insertItemBefore(elem, newSegment, i);
        // i++;
        const newSegment = path.createSVGPathSegLinetoAbs(lastM.x, lastM.y);

        newList.push(newSegment);
      }
    }

    // Avoiding trailing m
    if (i !== segments.numberOfItems - 1 || seg.pathSegType !== 2) {
      newList.push(seg);
    }
  }
  segments._list = newList;
  elem.setAttribute('d', svgedit.utilities.convertPath(elem));
};

const pathDSegment = (letter: string, points: number[][], morePoints?: number[], lastPoint?: number[]): string => {
  $.each(points, (i, pnt) => {
    points[i] = svgedit.units.shortFloat(pnt);
  });

  let segment = letter + points.join(' ');

  if (morePoints) {
    segment += ` ${morePoints.join(' ')}`;
  }

  if (lastPoint) {
    segment += ` ${svgedit.units.shortFloat(lastPoint)}`;
  }

  return segment;
};

// this is how we map paths to our preferred relative segment types
const pathMap = ['', 'z', 'M', 'm', 'L', 'l', 'C', 'c', 'Q', 'q', 'A', 'a', 'H', 'h', 'V', 'v', 'S', 's', 'T', 't'];

const convertPathSegToDPath = (segList: ISVGPathSeg[], toRel = false) => {
  let i;
  const len = segList.length;
  let curx = 0;
  let cury = 0;
  let d = '';
  let lastMove: [number, number] | null = null;

  for (i = 0; i < len; i += 1) {
    const seg = segList[i];
    // if these properties are not in the segment, set them to zero
    let x = seg.x || 0;
    let y = seg.y || 0;
    let x1 = seg.x1 || 0;
    let y1 = seg.y1 || 0;
    let x2 = seg.x2 || 0;
    let y2 = seg.y2 || 0;

    const type = seg.pathSegType;
    let letter = pathMap[type][`to${toRel ? 'Lower' : 'Upper'}Case`]();

    switch (type) {
      case 1: // z,Z closepath (Z/z)
        curx = lastMove ? lastMove[0] : 0;
        cury = lastMove ? lastMove[1] : 0;
        d += 'z';
        break;
      case 12: // absolute horizontal line (H)
        x -= curx;
      case 13: // relative horizontal line (h)
        if (toRel) {
          curx += x;
          letter = 'l';
        } else {
          x += curx;
          curx = x;
          letter = 'L';
        }

        // Convert to "line" for easier editing
        d += pathDSegment(letter, [[x, cury]]);
        break;
      case 14: // absolute vertical line (V)
        y -= cury;
      case 15: // relative vertical line (v)
        if (toRel) {
          cury += y;
          letter = 'l';
        } else {
          y += cury;
          cury = y;
          letter = 'L';
        }

        // Convert to "line" for easier editing
        d += pathDSegment(letter, [[curx, y]]);
        break;
      case 2: // absolute move (M)
      case 4: // absolute line (L)
      case 18: // absolute smooth quad (T)
        x -= curx;
        y -= cury;
      case 5: // relative line (l)
      case 3: // relative move (m)
        // If the last segment was a "z", this must be relative to
        if (lastMove && segList[i - 1].pathSegType === 1 && !toRel) {
          [curx, cury] = lastMove;
        }

      case 19: // relative smooth quad (t)
        if (toRel) {
          curx += x;
          cury += y;
        } else {
          x += curx;
          y += cury;
          curx = x;
          cury = y;
        }

        if (type === 2 || type === 3) {
          lastMove = [curx, cury];
        }

        d += pathDSegment(letter, [[x, y]]);
        break;
      case 6: // absolute cubic (C)
        x -= curx;
        x1 -= curx;
        x2 -= curx;
        y -= cury;
        y1 -= cury;
        y2 -= cury;
      case 7: // relative cubic (c)
        if (toRel) {
          curx += x;
          cury += y;
        } else {
          x += curx;
          x1 += curx;
          x2 += curx;
          y += cury;
          y1 += cury;
          y2 += cury;
          curx = x;
          cury = y;
        }

        d += pathDSegment(letter, [
          [x1, y1],
          [x2, y2],
          [x, y],
        ]);
        break;
      case 8: // absolute quad (Q)
        x -= curx;
        x1 -= curx;
        y -= cury;
        y1 -= cury;
      case 9: // relative quad (q)
        if (toRel) {
          curx += x;
          cury += y;
        } else {
          x += curx;
          x1 += curx;
          y += cury;
          y1 += cury;
          curx = x;
          cury = y;
        }

        d += pathDSegment(letter, [
          [x1, y1],
          [x, y],
        ]);
        break;
      case 10: // absolute elliptical arc (A)
        x -= curx;
        y -= cury;
      case 11: // relative elliptical arc (a)
        if (toRel) {
          curx += x;
          cury += y;
        } else {
          x += curx;
          y += cury;
          curx = x;
          cury = y;
        }

        if (seg.r1 === undefined || seg.r2 === undefined || seg.angle === undefined) break;

        d += pathDSegment(
          letter,
          [[seg.r1, seg.r2]],
          [seg.angle, seg.largeArcFlag ? 1 : 0, seg.sweepFlag ? 1 : 0],
          [x, y],
        );
        break;
      case 16: // absolute smooth cubic (S)
        x -= curx;
        x2 -= curx;
        y -= cury;
        y2 -= cury;
      case 17: // relative smooth cubic (s)
        if (toRel) {
          curx += x;
          cury += y;
        } else {
          x += curx;
          x2 += curx;
          y += cury;
          y2 += cury;
          curx = x;
          cury = y;
        }

        d += pathDSegment(letter, [
          [x2, y2],
          [x, y],
        ]);
        break;
      default:
        break;
    } // switch on path segment type
  } // for each segment

  return d;
};

const _smoothByPaperjs = (elem: SVGPathElement) => {
  const originD = elem.getAttribute('d') as string;
  // paper.setup();
  const proj = new paper.Project(document.createElement('canvas'));
  const items = proj.importSVG(`<svg>${elem.outerHTML}</svg>`);
  const path = items.children[0] as paper.Path;

  path.simplify(1);

  const svg = proj.exportSVG() as SVGElement;
  const group = svg.children[0];
  const group2 = group.children[0];
  const svgPath = group2.children[0];
  const d = svgPath.getAttribute('d') as string;

  console.log('Compress', ((d.length / originD.length) * 100).toFixed(2));
  elem.setAttribute('d', d);

  return d;
};

const reverseDPath = (dPath: string) => {
  // paper.setup();
  const proj = new paper.Project(document.createElement('canvas'));
  const items = proj.importSVG(`<svg><path x="0" y="0" d="${dPath}" /></svg>`);
  const path = items.children[0] as paper.Path;

  path.reverse();

  const svg = proj.exportSVG() as SVGElement;
  const group = svg.children[0];
  const group2 = group.children[0];
  const svgPath = group2.children[0] as ISVGPathElement;

  return svgPath.pathSegList;
};

/**
Change precision to 2
Merge consecutive L into C where possible
Remove L with 0 length
TODO: Merge C, Change straight C into L
*/
const smoothByFitPath = (elem: SVGPathElement) => {
  const d = elem.getAttribute('d')!;

  try {
    // d is local to the path. Its transform still applies to the simplified result.
    const simplified = simplifyPathD(d, { angle: 0, cx: 0, cy: 0 });

    // Update the element in place so callers that read it (e.g. image tracing) get the result.
    elem.setAttribute('d', simplified);

    return simplified;
  } catch (e) {
    console.log('Fit path error', e);
    elem.setAttribute('d', d);

    return d;
  }
};

const roundPoint = (point: paper.Point, precision = 4) => {
  return new paper.Point(round(point.x, precision), round(point.y, precision));
};

const roundPath = (path: paper.CompoundPath | paper.Path, precision = 4) => {
  if (path instanceof paper.CompoundPath) {
    path.children.forEach((child) => roundPath(child as paper.CompoundPath | paper.Path, precision));
  } else {
    path.segments.forEach((segment) => {
      segment.point = roundPoint(segment.point, precision);
      segment.handleIn = roundPoint(segment.handleIn, precision);
      segment.handleOut = roundPoint(segment.handleOut, precision);
    });
  }
};

const booleanOperation = (pathHTML1: string, pathHTML2: string, clipType: number, precision = 3) => {
  const operation = ['intersect', 'unite', 'subtract', 'exclude'][clipType];
  const previousProject = paper.project;
  const proj = new paper.Project(document.createElement('canvas'));

  try {
    const items = proj.importSVG(`<svg>${pathHTML1}${pathHTML2}</svg>`);
    const obj1 = items.children[0] as paper.CompoundPath | paper.Path | paper.Shape;
    const obj2 = items.children[1] as paper.CompoundPath | paper.Path | paper.Shape;
    const path1 = obj1 instanceof paper.Shape ? obj1.toPath() : obj1.clone();
    const path2 = obj2 instanceof paper.Shape ? obj2.toPath() : obj2.clone();

    // Round coordinates to reduce float precision issues
    roundPath(path1, precision);
    roundPath(path2, precision);

    (path1 as any)[operation](path2);
    obj1.remove();
    obj2.remove();
    path1.remove();
    path2.remove();

    const svg = proj.exportSVG() as SVGElement;
    const group = svg.children[0];
    const group2 = group.children[0];

    const svgPath = group2.children[0];

    return svgPath?.getAttribute('d') ?? null;
  } finally {
    proj.remove();
    previousProject?.activate();
  }
};

export const booleanOperationByPaperjs = (baseHTML: string, elem2: SVGElement, clipType: number) =>
  booleanOperation(baseHTML, elem2.outerHTML, clipType);

export const simplifyPath = (elem: any | SVGPathElement) => smoothByFitPath(elem);

// A coordinate edit keeps the node indices valid on both sides of the history entry.
const coordinateSelections = new WeakMap<ICommand, number[]>();

const handleHistoryEvent = (eventType: string, cmd: ICommand) => {
  const EventTypes = history.HistoryEventTypes;

  if (eventType === EventTypes.AFTER_APPLY || eventType === EventTypes.AFTER_UNAPPLY) {
    // Only cares for updating nodes in pathedit mode
    if (svgedit.path.path?.elem.isConnected && getMouseMode() === 'pathedit' && cmd.elem === svgedit.path.path.elem) {
      const selectedPath: ISVGPath = svgedit.path.path;
      const indices = coordinateSelections.get(cmd);

      selectedPath.reloadGeometry();

      if (indices) selectedPath.addPtsToSelection(indices);

      selectedPath.show(true).update();
      RightPanelController.updatePathEditPanel();
    } else {
      // Exit pathEditing mode if the command is not related to selectedPath
      clear();
    }
  }
};

const setRound = () => {
  const selectedPath: Path = svgedit.path.path;

  if (!selectedPath.selected_pts.length) return;

  selectedPath.storeD();
  selectedPath.selected_pts.forEach((nodeIndex) => selectedPath.createControlPointsAtGrip(nodeIndex, true));
  selectedPath.saveSegmentControlPointInfo();
  selectedPath.endChanges('Add control points');
};

const setSharp = () => {
  const selectedPath: ISVGPath = svgedit.path.path;

  selectedPath.storeD();

  const selection = selectedPath.selected_pts;

  selection.forEach((nodeIndex) => {
    selectedPath.stripCurvesAtNode(nodeIndex);
  });
  selectedPath.endChanges('Switch node type');
  selectedPath.init().addPtsToSelection(selection);
  selectedPath.show(true).update();
};

const applyNodeEdit = (
  path: Path,
  attrs: Record<string, null | string>,
  selection: number[],
  restoreNodes = false,
): void => {
  const { elem } = path;

  // An edited endpoint changes its own reference box. Freeze its placement
  // before writing d, or the unedited anchors will move as well.
  if (attrs.d && ['fill-box', 'stroke-box'].includes(elem.style.transformBox)) {
    try {
      Object.assign(attrs, placementAttributes(elem, '', renderedLocalMatrix(elem)));
    } catch {
      return;
    }
  }

  if (attrs.d && elem.style.getPropertyValue('d')) {
    const style = document.createElement('span').style;

    style.cssText = 'style' in attrs ? (attrs.style ?? '') : elem.style.cssText;
    style.removeProperty('d');
    attrs.style = style.cssText || null;
  }

  const command = changeAttribute(elem, attrs);

  if (!command) return;

  if (restoreNodes) coordinateSelections.set(command, [...selection]);

  // Changing one segment may shift the bounding box. Undo and redo must keep the rotation pivot.
  const transform = elem.getAttribute('transform');

  if (transform && !('transform' in attrs)) {
    const centered = attrs.d && !elem.hasAttribute(cornerAttribute) ? centerRotation(elem) : null;

    if (centered) {
      elem.setAttribute('d', centered.d);
      elem.setAttribute('transform', centered.transform);
      command.newValues.d = centered.d;
    }

    command.oldValues.transform = transform;
    command.newValues.transform = centered?.transform ?? transform;
  }

  svgCanvas.addCommandToHistory(command);
  path.reloadGeometry();
  path.addPtsToSelection(selection);
  path.show(true).update();
  RightPanelController.updatePathEditPanel();
  svgCanvas.call('changed', [elem]);
};

const removeSegment = (line: ISegment): void => {
  const path: null | Path = svgedit.path.path;

  if (
    !path ||
    path.dragging ||
    getMouseMode() !== 'pathedit' ||
    path.elem.getAttribute('d') !== path.lastD ||
    removableLine(path) !== line
  ) {
    return;
  }

  const d = path.segs
    .map((seg) => (seg === line ? 'M' + seg.item.x + ' ' + seg.item.y : seg.item._asPathString()))
    .join(' ');

  applyNodeEdit(path, { d }, []);
};

const setNodePosition = (start: NodePosition, axis: 'x' | 'y', mm: number): void => {
  const path: null | Path = svgedit.path.path;

  if (!path || path.dragging || getMouseMode() !== 'pathedit' || path.elem.getAttribute('d') !== path.lastD) return;

  const d = reposition(path, start, axis, mm);

  if (d) applyNodeEdit(path, { d }, path.selected_pts, start.nodes.length > 1);
};

const cutSegment = (target: CutTarget): void => {
  const path: null | Path = svgedit.path.path;

  if (!path || path.dragging || getMouseMode() !== 'pathedit') return;

  const attrs = cutAttributes(path, target);

  if (attrs) applyNodeEdit(path, attrs, []);
};

const positionNode = (target: PositionTarget, mm: { x: number; y: number }): void => {
  const path: null | Path = svgedit.path.path;

  if (!path || path.dragging || getMouseMode() !== 'pathedit') return;

  const d = positionedPath(path, target, mm);

  if (d) applyNodeEdit(path, { d }, path.selected_pts);
};

const straightenSegment = (segment: ISegment): void => {
  const path: null | Path = svgedit.path.path;

  if (
    !path ||
    path.dragging ||
    getMouseMode() !== 'pathedit' ||
    path.elem.getAttribute('d') !== path.lastD ||
    selectedCubic(path) !== segment
  ) {
    return;
  }

  const { selected_pts: selection } = path;
  // The editable list already has explicit absolute segments, including a closed contour's
  // return edge. Keep full precision on neighboring handles instead of rounding the path.
  const d = path.segs
    .map((seg) => (seg === segment ? `L${seg.item.x} ${seg.item.y}` : seg.item._asPathString()))
    .join(' ');
  const types = path.nodePoints.map(({ index, linkType }) => [
    index,
    selection.includes(index) ? LINKTYPE_CORNER : linkType,
  ]);

  applyNodeEdit(path, { d, 'data-nodeTypes': JSON.stringify(Object.fromEntries(types)) }, selection);
};

const connectEndpoints = (selectedPath: ISVGPath, pt1: number, pt2: number): void => {
  selectedPath.storeD();

  const newSegIndex = selectedPath.connectNodes(pt1, pt2);

  selectedPath.endChanges('connect');
  selectedPath.init();

  const newNodeIndex = selectedPath.segs[newSegIndex].endPoint?.index ?? 0;

  selectedPath.addPtsToSelection([newNodeIndex]);
  selectedPath.show(true).update();
};

const connectNodes = () => {
  const selectedPath: ISVGPath = svgedit.path.path;
  const [pt1, pt2] = selectedPath.selected_pts.map((i) => {
    const node = selectedPath.nodePoints[i];

    return (node.mSeg ?? node.prevSeg)?.index;
  });

  if (pt1 !== undefined && pt2 !== undefined) connectEndpoints(selectedPath, pt1, pt2);
};

const disconnectNode = () => {
  const selectedPath: ISVGPath = svgedit.path.path;
  const selection = selectedPath.selected_pts;

  selectedPath.storeD();

  const [selectedIndex] = selection;
  const prev = selectedPath.nodePoints[selectedIndex]?.prevSeg;

  if (!prev) return;

  const newSegIndex = selectedPath.disconnectNode(prev.index);

  selectedPath.endChanges('Disconnect');
  selectedPath.init();

  const newNodeIndex = selectedPath.segs[newSegIndex].endPoint?.index || 0;

  selectedPath.addPtsToSelection([newNodeIndex]);
  selectedPath.show(true).update();
};

const opencloseSubPath = () => {
  const path: Path = svgedit.path.path;

  if (path.selected_pts.length !== 1) return;

  const node = path.nodePoints[path.selected_pts[0]];
  const segment = node.mSeg ?? node.prevSeg;

  if (!segment || (!node.prevSeg && !node.nextSeg)) return;

  const { closingIndex, startingIndex } = path.findSubpath(segment.index);

  if (path.segs[closingIndex + 1]?.type === 1) disconnectNode();
  else connectEndpoints(path, startingIndex, closingIndex);
};

const setVertexCorners = (elem: Element, selected: number[] | undefined, update: Partial<Corner>): void => {
  const editing: Path | undefined = getMouseMode() === 'pathedit' ? svgedit.path.path : undefined;

  if (selected && (!editing || editing.elem !== elem || editing.selectedControlPoint)) return;

  const selection = cornerSelection(elem, selected ? editing!.selected_pts : undefined);

  if (!selection) return;

  const result = applyCorners(elem, setCorners(selection.model, selection.indices, update, constant.dpmm));

  if (!result?.command) return;

  svgCanvas.addCommandToHistory(result.command);

  if (editing?.elem === elem) {
    const indices = [...editing.selected_pts];

    editing.reloadGeometry();
    editing.addPtsToSelection(indices);
    editing.show(true).update();
    RightPanelController.updatePathEditPanel();
  } else if (result.path !== elem) {
    selectionManager.selectOnly([result.path], true);
  } else {
    resizeSelector(result.path);
  }

  svgCanvas.call('changed', [result.path]);
};

const pathActions = {
  addSubPath,
  booleanOperation,
  booleanOperationByPaperjs,
  canExtend: () => Boolean(selectedEndpoint()),
  clear,
  clonePathNode,
  connectNodes,
  // Convert a path to one with only absolute or relative values
  convertPath: svgedit.utilities.convertPath,
  convertPathSegToDPath,
  cutSegment,
  deletePathNode,
  disconnectNode,
  extendPath,
  finishPath,
  fixEnd,
  getNodePoint,
  handleHistoryEvent,
  hasDrawingPath: (): boolean => Boolean(drawnPath),
  linkControlPoints,
  mouseDown,
  mouseMove,
  mouseUp,
  moveNode,
  opencloseSubPath,
  penTarget,
  positionNode,
  removeSegment,
  reorient,
  resetOrientation,
  reverseDPath,
  select,
  setNodePosition,
  setRound,
  setSharp,
  setVertexCorners,
  simplifyPath,
  smoothPolylineIntoPath,
  straightenSegment,
  toEditMode,
  toSelectMode,
  zoomChange,
};

export type IPathActions = typeof pathActions;

export default (canvas: any): IPathActions => {
  svgCanvas = canvas;
  canvasEventEmitter.on('zoom-changed', (newZoom: number, oldZoom: number) => {
    zoomChange(oldZoom, newZoom);
  });

  return pathActions;
};
