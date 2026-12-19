/* eslint-disable no-case-declarations */
import type TextPathEdit from '@core/app/actions/beambox/textPathEdit';
import type { NodeLinkType } from '@core/app/constants/link-type-constants';
import { LINKTYPE_CORNER, LINKTYPE_SMOOTH, LINKTYPE_SYMMETRIC } from '@core/app/constants/link-type-constants';
import { setMouseMode } from '@core/app/stores/canvas/utils/mouseMode';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import type TextEdit from '@core/app/svgedit/text/textedit';
import { hasRenderedTransform } from '@core/app/svgedit/utils/renderedLocalMatrix';
import { cornerAttribute, readCorners, shapeModel, writeCorners } from '@core/app/svgedit/vertexCorners/model';
import { type CornerModel, editSource, nodeEditPath, splitArc } from '@core/app/svgedit/vertexCorners/utils/geometry';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { ICommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';
import type { IPathNodePoint, ISVGPath, ISVGPathSeg, SegmentChanges } from '@core/interfaces/ISVGPath';
import type ISVGPathElement from '@core/interfaces/ISVGPathElement';

import DenseGrips, { DENSE_THRESHOLD } from './DenseGrips';
import PathNodePoint from './PathNodePoint';
import Segment from './Segment';
import type SegmentControlPoint from './SegmentControlPoint';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const { svgedit } = window;

// One listener for the overlay. Legacy jQuery keeps detached grips in its
// event cache when each anchor registers its own double-click handler.
const onGripDoubleClick = ({ target }: MouseEvent): void => {
  if (!(target instanceof Element)) return;

  const match = /^pathpointgrip_(\d+)$/.exec(target.id);
  const path: null | Path = svgedit.path.path;

  if (!match || !path) return;

  const index = Number(match[1]);

  if (path.nodePoints[index]?.elem === target) path.createControlPointsAtGrip(index);
};

const isCollinear = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) =>
  Math.abs(x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2)) <= 0.0001;

const readNodeInfo = (elem: Element, name: string): Record<number, unknown> => {
  const raw = elem.getAttribute(name);

  if (!raw) return {};

  try {
    const value = JSON.parse(raw);

    return typeof value === 'object' && value !== null ? Object.fromEntries(Object.entries(value)) : {};
  } catch {
    return {};
  }
};

interface PathEntry {
  item: ISVGPathSeg;
  link?: NodeLinkType;
  quadEnd?: boolean;
}

export default class Path implements ISVGPath {
  elem: ISVGPathElement;

  // The live element always contains the manufacturable outline. Only the grip geometry is detached.
  geometry!: ISVGPathElement;

  private cornerModel: CornerModel | null = null;

  private inlineSource = false;

  private previousStyle?: string;

  private lastCorners: null | string = null;

  private lastNodeTypes: null | string = null;

  private lastSegInfo: null | string = null;

  private topologyChanged = false;

  private splitSegments?: Set<number>;

  segs: Segment[];

  selected_pts: number[];

  selectedPointIndex = -1;

  selectedControlPoint?: SegmentControlPoint;

  nodePoints: IPathNodePoint[] = [];

  denseGrips?: DenseGrips;

  first_seg: null | Segment = null;

  matrix: null | SVGMatrix = null;

  dragging: [number, number] | false = false;

  dragctrl = false;

  lastD = '';

  imatrix: null | SVGMatrix = null;

  constructor(elem: SVGPathElement) {
    if (!elem || elem.tagName !== 'path') {
      throw new Error('svgedit.path.Path constructed without a <path> element');
    }

    this.elem = elem as ISVGPathElement;
    this.segs = [];
    this.selected_pts = [];
    svgedit.path.path?.denseGrips?.dispose();
    svgedit.path.path = this;
    this.reloadGeometry();
  }

  reloadGeometry(): void {
    this.splitSegments = undefined;
    this.inlineSource = Boolean(this.elem.style.getPropertyValue('d'));
    this.previousStyle = undefined;
    this.cornerModel = this.inlineSource ? shapeModel(this.elem) : readCorners(this.elem);
    this.geometry = this.elem;

    // Restoring an exact sharp d can also restore shorthand or an implicit closing edge.
    if (!this.cornerModel && this.needsAbsoluteSegments()) {
      this.cornerModel = { corners: {}, source: this.elem.getAttribute('d')!, version: 1 };
    }

    if (this.cornerModel) {
      this.geometry = this.elem.cloneNode(false) as ISVGPathElement;
      this.geometry.style.removeProperty('d');
      this.geometry.setAttribute('d', nodeEditPath(this.cornerModel.source));
      this.geometry.removeAttribute(cornerAttribute);
    }

    this.storeD();
    this.init();
  }

  private needsAbsoluteSegments(): boolean {
    const list = this.elem.pathSegList;
    let start: ISVGPathSeg | undefined;
    let previous: ISVGPathSeg | undefined;

    for (let i = 0; i < list.numberOfItems; i++) {
      const seg = list.getItem(i);

      if (![1, 2, 4, 6, 8, 10].includes(seg.pathSegType)) return true;

      if (seg.pathSegType === 2) start = seg;

      if (seg.pathSegType === 1 && (start?.x !== previous?.x || start?.y !== previous?.y)) return true;

      previous = seg;
    }

    return false;
  }

  private renderEditedSource(): void {
    if (this.cornerModel) {
      const source = this.geometry.getAttribute('d')!;

      if (this.inlineSource) {
        this.previousStyle = this.elem.getAttribute('style') ?? '';
        this.elem.style.removeProperty('d');
        this.inlineSource = false;
      }

      if (Object.keys(this.cornerModel.corners).length) {
        writeCorners(this.elem, editSource(this.cornerModel, source, this.topologyChanged));
      } else {
        this.elem.removeAttribute(cornerAttribute);
        this.elem.setAttribute('d', source);
      }
    }
  }

  init(): Path {
    const grips: SVGGElement = svgedit.path.getGripContainer();

    this.denseGrips?.dispose();
    this.denseGrips = undefined;
    grips.addEventListener('dblclick', onGripDoubleClick);
    for (const grip of grips.children) grip.setAttribute('display', 'none');

    const segList = this.geometry.pathSegList;
    const segInfo = readNodeInfo(this.elem, 'data-segInfo');
    const nodeTypes = readNodeInfo(this.elem, 'data-nodeTypes');
    const splits = this.splitSegments;

    if (splits) {
      // A split inserts a grip after the segment's start, even on a closing
      // edge. Walk the old indices backwards once for a multi-node split.
      let offset = splits.size;
      const shift = (info: Record<number, unknown>, index: number) => {
        if (info[index] !== undefined) info[index + offset] = info[index];
        else delete info[index + offset];
      };

      for (let i = this.segs.length - 1; i >= 0 && offset; i--) {
        const seg = this.segs[i];

        shift(segInfo, i);

        if (seg.endPoint && !seg.mate) shift(nodeTypes, seg.endPoint.index);

        if (splits.has(i)) {
          offset--;

          if (seg.startPoint) delete nodeTypes[seg.startPoint.index + 1 + offset];

          shift(segInfo, i);
        }
      }
      this.splitSegments = undefined;
    }

    const len = segList.numberOfItems;

    this.segs = [];
    this.nodePoints = [];
    this.selected_pts = [];
    this.selectedControlPoint = undefined;
    this.first_seg = null;

    // Set up segs array
    for (let i = 0; i < len; i += 1) {
      const item = segList.getItem(i);
      const segment = new Segment(i, item, this);

      this.segs.push(segment);
    }

    const { segs } = this;
    let startIndex = 0;
    let lastGrip: IPathNodePoint | undefined;

    for (let i = 0; i < len; i += 1) {
      const seg = segs[i];
      const nextSeg = i + 1 >= len ? null : segs[i + 1];
      const prevSeg = i - 1 < 0 ? null : segs[i - 1];
      let startSeg;

      if (seg.type === 2) {
        if (prevSeg && prevSeg.type !== 1) {
          // New sub-path, last one is open,
          // so add a grip to last sub-path's first point
          startSeg = segs[startIndex];
          startSeg.next = segs[startIndex + 1];
          startSeg.next.prev = startSeg;
        }

        // Remember that this is a starter seg
        const nodePoint = new PathNodePoint(seg.item.x, seg.item.y, seg, this);

        nodePoint.index = this.nodePoints.length;
        this.nodePoints.push(nodePoint);
        seg.endPoint = nodePoint;
        lastGrip = nodePoint;
        startIndex = i;
      } else if (!lastGrip) {
        continue;
      } else if (nextSeg && nextSeg.type === 1) {
        // This is the last real segment of a closed sub-path
        // Next is first seg after "M"
        seg.next = segs[startIndex + 1];

        // First seg after "M"'s prev is this
        seg.next.prev = seg;
        seg.mate = segs[startIndex];

        const { controlPoints } = seg.getNodePointAndControlPoints();
        // First grip point
        const nodePoint = segs[startIndex].endPoint;

        if (!nodePoint) continue;

        nodePoint.setPrevSeg(seg);
        seg.startPoint = lastGrip;
        seg.endPoint = nodePoint;

        if (controlPoints.length === 2) {
          lastGrip.addControlPoint(controlPoints[0]);
          nodePoint.addControlPoint(controlPoints[1]);
        } else if (controlPoints.length === 1) {
          if (segInfo[i]) {
            nodePoint.addControlPoint(controlPoints[0]);
          } else {
            lastGrip.addControlPoint(controlPoints[0]);
          }
        }

        nodePoint.prev = lastGrip;
        lastGrip.next = nodePoint;
        lastGrip.nextSeg = seg;

        if (this.first_seg == null) {
          this.first_seg = seg;
        }
      } else if (!nextSeg) {
        if (seg.type !== 1) {
          // Last seg, doesn't close so add a grip
          // to last sub-path's first point
          startSeg = segs[startIndex];
          startSeg.next = segs[startIndex + 1];
          startSeg.next.prev = startSeg;

          const { controlPoints, nodePoint } = seg.getNodePointAndControlPoints();

          nodePoint.index = this.nodePoints.length;
          this.nodePoints.push(nodePoint);
          seg.startPoint = lastGrip;
          seg.endPoint = nodePoint;

          if (controlPoints.length === 2) {
            lastGrip.addControlPoint(controlPoints[0]);
            nodePoint.addControlPoint(controlPoints[1]);
          } else if (controlPoints.length === 1) {
            if (segInfo[i]) {
              nodePoint.addControlPoint(controlPoints[0]);
            } else {
              lastGrip.addControlPoint(controlPoints[0]);
            }
          }

          nodePoint.prev = lastGrip;
          lastGrip.next = nodePoint;
          lastGrip.nextSeg = seg;
          lastGrip = nodePoint;

          if (!this.first_seg) {
            // Open path, so set first as real first and add grip
            this.first_seg = segs[startIndex];
          }
        }
      } else if (seg.type !== 1) {
        // Regular segment, so add grip and its "next"
        const { controlPoints, nodePoint } = seg.getNodePointAndControlPoints();

        nodePoint.index = this.nodePoints.length;
        this.nodePoints.push(nodePoint);
        seg.startPoint = lastGrip;
        seg.endPoint = nodePoint;

        if (controlPoints.length === 2) {
          lastGrip.addControlPoint(controlPoints[0]);
          nodePoint.addControlPoint(controlPoints[1]);
        } else if (controlPoints.length === 1) {
          if (segInfo[i]) {
            nodePoint.addControlPoint(controlPoints[0]);
          } else {
            lastGrip.addControlPoint(controlPoints[0]);
          }
        }

        nodePoint.prev = lastGrip;
        lastGrip.next = nodePoint;
        lastGrip.nextSeg = seg;
        lastGrip = nodePoint;

        // Don't set its "next" if it's an "M"
        if (nextSeg && nextSeg.type !== 2) {
          seg.next = nextSeg;
          seg.next.prev = seg;
        }
      }
    }
    for (let i = 0; i < this.nodePoints.length; i += 1) {
      const nodeType = nodeTypes[i];

      if (nodeType === LINKTYPE_CORNER || nodeType === LINKTYPE_SMOOTH || nodeType === LINKTYPE_SYMMETRIC) {
        this.nodePoints[i].linkType = nodeType;
      } else {
        const node = this.nodePoints[i];
        const a = node.controlPoints[0];
        const b = node.controlPoints[1];

        if (a && b) {
          if (isCollinear(a.x, a.y, node.x, node.y, b.x, b.y)) {
            node.linkType = LINKTYPE_SMOOTH;

            const dA = Math.hypot(a.x - node.x, a.y - node.y);
            const dB = Math.hypot(b.x - node.x, b.y - node.y);

            if (Math.abs(dA - dB) <= 0.0001) {
              node.linkType = LINKTYPE_SYMMETRIC;
            }
          }
        }
      }
    }

    if (splits) {
      if (this.elem.hasAttribute('data-nodeTypes')) this.saveNodeTypeInfo();

      if (this.elem.hasAttribute('data-segInfo')) this.saveSegmentControlPointInfo();
    }

    return this;
  }

  eachSeg(fn: (index: number) => boolean | void): void {
    let i;
    const len = this.segs.length;

    for (i = 0; i < len; i += 1) {
      const ret = fn.call(this.segs[i], i);

      if (ret === false) {
        break;
      }
    }
  }

  addSeg(index: number, interpolation = 0.5): void {
    this.topologyChanged = true;

    const t = interpolation;
    // Adds a new segment
    const seg = this.segs[index];

    if (!seg?.prev) return;

    const { prev } = seg;
    let newseg;
    let newX;
    let newY;

    switch (seg.item.pathSegType) {
      case 4:
        newX = seg.item.x * (1 - t) + prev.item.x * t;
        newY = seg.item.y * (1 - t) + prev.item.y * t;
        newseg = this.geometry.createSVGPathSegLinetoAbs(newX, newY);
        break;
      case 6: // make it a curved segment to preserve the shape (WRS)
        // http://en.wikipedia.org/wiki/De_Casteljau%27s_algorithm#Geometric_interpretation
        const p0x = prev.item.x * t + seg.item.x1 * (1 - t);
        const p1x = seg.item.x1 * t + seg.item.x2 * (1 - t);
        const p2x = seg.item.x2 * t + seg.item.x * (1 - t);
        const p01x = p0x * t + p1x * (1 - t);
        const p12x = p1x * t + p2x * (1 - t);

        newX = p01x * t + p12x * (1 - t);

        const p0y = prev.item.y * t + seg.item.y1 * (1 - t);
        const p1y = seg.item.y1 * t + seg.item.y2 * (1 - t);
        const p2y = seg.item.y2 * t + seg.item.y * (1 - t);
        const p01y = p0y * t + p1y * (1 - t);
        const p12y = p1y * t + p2y * (1 - t);

        newY = p01y * t + p12y * (1 - t);
        newseg = this.geometry.createSVGPathSegCurvetoCubicAbs(newX, newY, p0x, p0y, p01x, p01y);

        const pts = [seg.item.x, seg.item.y, p12x, p12y, p2x, p2y];

        svgedit.path.replacePathSeg(seg.type, index, pts, this.geometry);
        break;
      case 8: {
        const { x, x1, y, y1 } = seg.item;
        const ax = prev.item.x * t + x1 * (1 - t);
        const ay = prev.item.y * t + y1 * (1 - t);
        const bx = x1 * t + x * (1 - t);
        const by = y1 * t + y * (1 - t);

        newseg = this.geometry.createSVGPathSegCurvetoQuadraticAbs(
          ax * t + bx * (1 - t),
          ay * t + by * (1 - t),
          ax,
          ay,
        );
        svgedit.path.replacePathSeg(seg.type, index, [x, y, bx, by], this.geometry);
        break;
      }
      case 10: {
        const arc = seg.item;
        const split = splitArc(prev.item, arc._asPathString(), 1 - t);

        if (!split) return;

        const { angle, sweepFlag, x, y } = arc;

        if (angle === undefined || sweepFlag === undefined) return;

        newseg = this.geometry.createSVGPathSegArcAbs(
          split.x,
          split.y,
          split.rX,
          split.rY,
          angle,
          split.firstLarge,
          sweepFlag,
        );
        svgedit.path.replacePathSeg(
          seg.type,
          index,
          [x, y, split.rX, split.rY, angle, split.secondLarge, sweepFlag],
          this.geometry,
        );
        break;
      }
      default:
        return;
    }

    svgedit.path.insertItemBefore(this.geometry, newseg, index);

    if (this.elem.hasAttribute('data-nodeTypes') || this.elem.hasAttribute('data-segInfo')) {
      this.splitSegments ??= new Set();
      this.splitSegments.add(index);
    }
  }

  stripCurvesAtNode(nodeIndex: number): void {
    // A closed contour has a return edge and Z without extra nodes. Segment and node indices
    // diverge after that, and the first node's incoming curve is the closing edge.
    const { nextSeg, prevSeg } = this.nodePoints[nodeIndex];
    const segChanges: SegmentChanges = {};

    for (const seg of [prevSeg, nextSeg]) {
      if (!seg?.endPoint || ![6, 8].includes(seg.item.pathSegType)) continue;

      const { x, y } = seg.endPoint;

      segChanges[seg.index] = { pathSegType: 4, x, y };
    }

    this.applySegChanges(segChanges);
  }

  findSubpath(segIndex: number): {
    closingIndex: number;
    isHead: boolean;
    pathSize: number;
    startingIndex: number;
  } {
    // Starts with a move command and ends without closing command
    let closingIndex = this.segs.length - 1;

    for (let i = segIndex + 1; i < this.segs.length; i += 1) {
      closingIndex = i;

      if (this.segs[i].item.pathSegType < 4) {
        closingIndex = i - 1;
        break;
      }
    }

    // Find subpath starting
    let startingIndex = -1;

    for (let i = segIndex; i >= 0; i -= 1) {
      if (this.segs[i].item.pathSegType < 4) {
        startingIndex = i;
        break;
      }
    }

    if (startingIndex < 0) {
      throw new Error(`Unable to find starting seg from ${segIndex}`);
    }

    if (![2, 3].includes(this.segs[startingIndex].item.pathSegType)) {
      throw new Error('The starting segment must be a MoveTo command');
    }

    const pathSize = closingIndex - startingIndex;

    if (pathSize < 1) {
      throw new Error(`Cannot find valid subpath from index ${segIndex} ${startingIndex}~${closingIndex}`);
    }

    const isHead = startingIndex === segIndex;

    return {
      closingIndex,
      isHead,
      pathSize,
      startingIndex,
    };
  }

  // Carry anchor linkage and quadratic handle ownership with the segments
  // while their numeric indices change. Z and the explicit return share M's node.
  private entries(): PathEntry[] {
    return this.segs.map(({ controlPoints, endPoint, item, type }) => ({
      item,
      link: endPoint?.linkType,
      quadEnd: type === 8 && controlPoints[0]?.nodePoint === endPoint,
    }));
  }

  private replaceEntries(entries: PathEntry[]) {
    const types: Record<number, number> = {};
    const controls: Record<number, number> = {};
    let node = 0;

    entries.forEach(({ item, link, quadEnd }, i) => {
      if (item.pathSegType === 8) controls[i] = Number(quadEnd);

      if (item.pathSegType === 1 || entries[i + 1]?.item.pathSegType === 1) return;

      types[node++] = link ?? LINKTYPE_CORNER;
    });

    this.topologyChanged = true;
    this.geometry.setAttribute('d', entries.map(({ item }) => item._asPathString()).join(' '));

    if (this.elem.hasAttribute('data-nodeTypes')) this.elem.setAttribute('data-nodeTypes', JSON.stringify(types));

    if (this.elem.hasAttribute('data-segInfo') || Object.values(controls).some(Boolean)) {
      this.elem.setAttribute('data-segInfo', JSON.stringify(controls));
    }
  }

  private reverseContour(entries: PathEntry[]): PathEntry[] {
    const last = entries.at(-1)!;
    const result: PathEntry[] = [
      { item: this.geometry.createSVGPathSegMovetoAbs(last.item.x, last.item.y), link: last.link },
    ];

    for (let i = entries.length - 1; i > 0; i--) {
      const edge = entries[i];
      const { item: previous, link } = entries[i - 1];
      const item = edge.item.clone();

      item.x = previous.x;
      item.y = previous.y;

      if (item.pathSegType === 6) {
        [item.x1, item.x2] = [item.x2, item.x1];
        [item.y1, item.y2] = [item.y2, item.y1];
      } else if (item.pathSegType === 10) {
        item.sweepFlag = !item.sweepFlag;
      }

      result.push({ item, link, quadEnd: !edge.quadEnd });
    }

    return result;
  }

  connectNodes(pt1: number, pt2: number): number {
    const first = this.findSubpath(pt1);
    const second = this.findSubpath(pt2);
    const entries = this.entries();

    if (first.startingIndex === second.startingIndex) {
      const { closingIndex, startingIndex } = first;
      const start = entries[startingIndex].item;
      const end = entries[closingIndex].item;
      const close = [{ item: this.geometry.createSVGPathSegClosePath() }];

      if (start.x !== end.x || start.y !== end.y) {
        close.unshift({ item: this.geometry.createSVGPathSegLinetoAbs(start.x, start.y) });
      }

      entries.splice(closingIndex + 1, 0, ...close);
      this.replaceEntries(entries);

      return startingIndex;
    }

    // Keep SVG command types and full precision. A round trip through a
    // drawing library converts arcs and quadratics to relative cubic curves.
    const a = entries.slice(first.startingIndex, first.closingIndex + 1);
    const b = entries.slice(second.startingIndex, second.closingIndex + 1);
    const left = first.isHead ? this.reverseContour(a) : a;
    const right = second.isHead ? b : this.reverseContour(b);
    const end = left.at(-1)!.item;
    const { x, y } = right[0].item;

    if (end.x === x && end.y === y) right.shift();
    else right[0].item = this.geometry.createSVGPathSegLinetoAbs(x, y);

    const rest = entries.filter(
      (_, i) =>
        (i < first.startingIndex || i > first.closingIndex) && (i < second.startingIndex || i > second.closingIndex),
    );

    this.replaceEntries([...left, ...right, ...rest]);

    return 0;
  }

  disconnectNode(segIndex: number): number {
    const { closingIndex, startingIndex } = this.findSubpath(segIndex);
    const entries = this.entries();
    const { item, link } = entries[segIndex];
    const start = { item: this.geometry.createSVGPathSegMovetoAbs(item.x, item.y), link };

    if (this.segs[closingIndex + 1]?.type === 1) {
      // Rotate the closed contour so the selected point is at both free ends.
      this.replaceEntries([
        ...entries.slice(0, startingIndex),
        start,
        ...entries.slice(segIndex + 1, closingIndex + 1),
        ...entries.slice(startingIndex + 1, segIndex + 1),
        ...entries.slice(closingIndex + 2),
      ]);

      return closingIndex;
    }

    entries.splice(segIndex + 1, 0, start);
    this.replaceEntries(entries);

    return segIndex;
  }

  onDelete(textEdit: Pick<typeof TextEdit, 'renderText'>, textPathEdit: Pick<typeof TextPathEdit, 'detachText'>): void {
    if (this.selectedControlPoint) {
      this.deleteCtrlPoint();
      this.saveSegmentControlPointInfo();
      this.endChanges('Delete Path Control Point');
    } else if (this.selected_pts.length > 0) {
      const count = this.nodePoints.length;

      this.deleteNodePoints(this.selected_pts);

      if (this.nodePoints.length === count) return;

      this.clearSelection();

      if (this.segs.length > 0) {
        // Record the reindexed metadata before history captures the deletion.
        this.saveNodeTypeInfo();
        this.saveSegmentControlPointInfo();
        this.endChanges('Delete Path Node Point(s)');
      } else {
        const batchCmd = new svgedit.history.BatchCommand('Delete Path Node and Delete Path');
        const changeDCmd = this.endChanges('Delete Path Node Point(s)', true);

        if (changeDCmd) {
          batchCmd.addSubCommand(changeDCmd);
        }

        let parent = this.elem.parentNode;

        if (parent) {
          if ((parent as SVGElement).getAttribute('data-textpath-g')) {
            const { cmd, text } = textPathEdit.detachText(parent as SVGGElement, true);

            if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);

            textEdit.renderText(text);
            parent = this.elem.parentNode;
          }

          if (parent) {
            const { nextSibling } = this.elem;

            this.elem.remove();

            batchCmd.addSubCommand(new svgedit.history.RemoveElementCommand(this.elem, nextSibling, parent));
          }
        }

        if (!batchCmd.isEmpty()) {
          svgCanvas.undoMgr.addCommandToHistory(batchCmd);
        }

        setMouseMode('select');
      }
    }
  }

  deleteCtrlPoint(): void {
    if (this.selectedControlPoint) {
      const segChanges = this.selectedControlPoint.delete();

      this.applySegChanges(segChanges);

      const { nodePoint } = this.selectedControlPoint;

      if (nodePoint) this.addPtsToSelection([nodePoint.index]);

      this.selectedControlPoint = undefined;
    }
  }

  deleteNodePoints(indices: number[]): void {
    // sort in descending order
    const sortedIndices = [...indices].sort((a, b) => b - a);

    this.hideAllNodes();
    for (let i = 0; i < sortedIndices.length; i += 1) {
      const nodePoint = this.nodePoints[sortedIndices[i]];

      // A two-anchor loop with no surviving handles would become a
      // line from the remaining anchor to itself.
      if (
        nodePoint.next &&
        nodePoint.prev === nodePoint.next &&
        !nodePoint.next.isSelected &&
        !nodePoint.next.controlPoints.length
      ) {
        continue;
      }

      const { segChanges, segIndexToRemove } = nodePoint.delete();

      this.applySegChanges(segChanges);
      this.nodePoints.splice(sortedIndices[i], 1);

      if (segIndexToRemove !== undefined) this.deleteSeg(segIndexToRemove);
    }
    this.nodePoints = this.nodePoints.filter((node) => node.prevSeg || node.nextSeg);
    this.nodePoints.forEach((node, i) => {
      node.index = i;
    });
    this.showAllNodes();
  }

  private deleteSeg(index: number): void {
    this.topologyChanged = true;

    const seg = this.segs[index];

    if (!seg) return;

    if (seg.endPoint && seg.endPoint.prevSeg === seg) {
      seg.endPoint.setPrevSeg(seg.prev?.type === 2 ? undefined : seg.prev);
    }

    if (seg.startPoint && seg.startPoint.nextSeg === seg) seg.startPoint.nextSeg = seg.next;

    seg.controlPoints.forEach((cp) => {
      if (cp.seg === seg) {
        cp.removeFromNodePoint();
        cp.hide();
      }
    });

    if (seg.prev) seg.prev.next = seg.next;

    if (seg.next) seg.next.prev = seg.prev;

    // Clean Up M or Mz seg
    if (index > 0 && this.segs[index - 1].type === 2) {
      const mSegIndex = index - 1;

      if (index === this.segs.length - 1 || this.segs[index + 1].type === 2 || this.segs[index + 1].type === 1) {
        // Delete z seg
        if (this.segs.length - 1 > index && this.segs[index + 1].type === 1) {
          const zSegIndex = index + 1;

          this.deleteSeg(zSegIndex);
        }

        // Delete M seg
        this.deleteSeg(mSegIndex);
        index -= 1;

        if (seg.startPoint && !seg.startPoint.isSelected) {
          seg.startPoint.hide();
        }
      }
    }

    const segList = this.geometry.pathSegList;

    segList.removeItem(index);
    this.segs.splice(index, 1);
    this.segs.forEach((segment, i) => {
      segment.index = i;
    });
  }

  subpathIsClosed(index: number): boolean {
    // Check if subpath is already open
    for (let i = index; i < this.segs.length; i += 1) {
      if (this.segs[i].type === 2) return false; // Found M first, so open

      if (this.segs[i].type === 1) return true; // Found Z first, so closed
    }

    return false;
  }

  clearSelection(): void {
    this.nodePoints.forEach((nodePoint) => {
      if (nodePoint.isSelected) nodePoint.setSelected(false, false);
    });
    this.selected_pts = [];
    this.selectedControlPoint = undefined;
  }

  storeD(): void {
    this.lastD = this.elem.getAttribute('d') ?? '';
    this.lastCorners = this.elem.getAttribute(cornerAttribute);
    this.lastNodeTypes = this.elem.getAttribute('data-nodeTypes');
    this.lastSegInfo = this.elem.getAttribute('data-segInfo');
    this.topologyChanged = false;
  }

  show(y: boolean) {
    if (y) {
      this.showAllNodes();
    } else {
      this.hideAllNodes();
    }

    return this;
  }

  showAllNodes(): Path {
    const area = document.getElementById('workarea');

    if (area && this.nodePoints.length >= DENSE_THRESHOLD) {
      this.denseGrips ??= new DenseGrips(this, area, svgedit.path.getGripContainer());
      this.denseGrips.render();

      return this;
    }

    this.nodePoints.forEach((nodePoint) => {
      nodePoint.show();
    });

    return this;
  }

  hideAllNodes(): Path {
    if (this.denseGrips) {
      this.denseGrips.dispose();
      this.denseGrips = undefined;
      this.nodePoints.forEach((point) => {
        point.elem = undefined;
        point.controlPoints.forEach((cp) => {
          if (cp.elem) cp.hide();
        });
      });

      return this;
    }

    this.nodePoints.forEach((nodePoint) => {
      nodePoint.hide();
    });

    return this;
  }

  updateAllNodes(): Path {
    if (this.denseGrips) {
      this.denseGrips.render();

      return this;
    }

    this.nodePoints.forEach((nodePoint) => {
      nodePoint.update();
    });

    return this;
  }

  endChanges(text: string, isSub = false): ICommand | null {
    const { elem, lastD } = this;

    if (this.cornerModel) {
      this.renderEditedSource();
      // Keep the detached list through this gesture, even if all its joins became ineligible.
      this.cornerModel = readCorners(elem) ?? { corners: {}, source: this.geometry.getAttribute('d')!, version: 1 };
    } else if (!this.denseGrips) {
      // A live dense path already contains only absolute commands (reloadGeometry).
      // Re-converting on release would re-parse and round even the untouched segments.
      elem.setAttribute('d', svgedit.utilities.convertPath(elem));
    }

    const cmd = new svgedit.path.ChangeElementCommand(
      elem,
      {
        [cornerAttribute]: this.lastCorners,
        d: lastD,
        'data-nodeTypes': this.lastNodeTypes,
        'data-segInfo': this.lastSegInfo,
        ...(this.previousStyle !== undefined && { style: this.previousStyle }),
      },
      text,
    );

    // Done can recenter a rotation. Both saved d values use the pre-Done pivot.
    const transform = elem.getAttribute('transform');

    if (transform) {
      cmd.oldValues.transform = transform;
      cmd.newValues.transform = transform;
    }

    if (!isSub) {
      svgCanvas.addCommandToHistory(cmd);
    }

    this.previousStyle = undefined;
    this.storeD();
    svgCanvas.call('changed', [elem]);

    return isSub ? cmd : null;
  }

  createControlPointsAtGrip(index: number, deferHistory = false): void {
    const nodePoint = this.nodePoints[index];
    let segChanges = nodePoint.createControlPoints();

    svgedit.path.path.applySegChanges(segChanges);
    segChanges = nodePoint.setNodeType(nodePoint.linkType);
    svgedit.path.path.applySegChanges(segChanges);

    if (deferHistory) return;

    // New quadratic handles need their owner recorded before undo/redo rebuilds the graph.
    this.saveSegmentControlPointInfo();
    this.endChanges('Add control points');
  }

  applySegChanges(segChanges: SegmentChanges, pending?: Map<number, ISVGPathSeg>): void {
    Object.entries(segChanges).forEach(([key, changes]) => {
      const index = Number(key);
      const segItem = this.segs[index].item;
      const pathSegType = changes.pathSegType || segItem.pathSegType;

      this.segs[index].type = pathSegType;

      let newPoints;

      if (pathSegType === 6) {
        // C
        newPoints = [
          changes.x ?? segItem.x,
          changes.y ?? segItem.y,
          changes.x1 ?? segItem.x1,
          changes.y1 ?? segItem.y1,
          changes.x2 ?? segItem.x2,
          changes.y2 ?? segItem.y2,
        ];
      } else if (pathSegType === 8) {
        // Q
        newPoints = [
          changes.x ?? segItem.x,
          changes.y ?? segItem.y,
          changes.x1 ?? segItem.x1,
          changes.y1 ?? segItem.y1,
        ];
      } else if (pathSegType === 10) {
        newPoints = [
          changes.x ?? segItem.x,
          changes.y ?? segItem.y,
          changes.r1 ?? segItem.r1,
          changes.r2 ?? segItem.r2,
          changes.angle ?? segItem.angle,
          changes.largeArcFlag ?? segItem.largeArcFlag,
          changes.sweepFlag ?? segItem.sweepFlag,
        ];
      } else if (pathSegType === 2 || pathSegType === 4) {
        // M or L
        newPoints = [changes.x ?? segItem.x, changes.y ?? segItem.y];
      }

      const newItem = pending
        ? svgedit.path.createPathSeg(pathSegType, newPoints, this.geometry)
        : svgedit.path.replacePathSeg(pathSegType, index, newPoints, this.geometry);

      // The other endpoint of this curve may move in the same batch.
      this.segs[index].item = newItem;
      pending?.set(index, newItem);
    });
  }

  private moveSegments(move: (apply: (changes: SegmentChanges) => void) => void) {
    const list = this.geometry.pathSegList;
    const pending = list.replaceItems ? new Map<number, ISVGPathSeg>() : undefined;

    move((changes) => this.applySegChanges(changes, pending));

    if (pending?.size) list.replaceItems!(pending);

    this.renderEditedSource();
  }

  movePts(d_x: number, d_y: number): void {
    this.moveSegments((apply) => {
      for (const nodeIndex of this.selected_pts) {
        const index = nodeIndex === this.nodePoints.length ? 0 : nodeIndex;

        apply(this.nodePoints[index].move(d_x, d_y));
      }
    });

    if (!this.dragging) this.denseGrips?.render();
  }

  moveCtrl(d_x: number, d_y: number): void {
    const control = this.selectedControlPoint;

    if (!control) return;

    this.moveSegments((apply) => {
      apply(control.move(d_x, d_y));
      apply(control.moveLinkedControlPoint());
    });
  }

  selectPt(pt: number): void {
    this.clearSelection();

    if (pt == null) {
      for (let i = 0; i < this.segs.length; i += 1) {
        if (this.segs[i].prev) pt = i;
      }
    }

    this.addPtsToSelection(pt);
  }

  selectCtrlPoint(segIndex: number, controlPointIndex: string): void {
    const seg = this.segs[segIndex];
    const controlPoint = seg?.controlPoints.find((cp) => cp.index === Number.parseInt(controlPointIndex, 10));

    if (!controlPoint?.nodePoint) return;

    const { nodePoint } = controlPoint;

    if (this.selected_pts.length !== 1 || this.selected_pts[0] !== nodePoint.index) {
      this.clearSelection();
      this.addPtsToSelection([nodePoint.index]);
    }

    nodePoint.setHighlight(false);
    controlPoint.nodePoint.controlPoints.forEach((cp) => {
      cp.setSelected(cp === controlPoint);
    });
    this.selectedControlPoint = controlPoint;
  }

  addPtsToSelection(indexes: number | number[]) {
    if (!Array.isArray(indexes)) {
      indexes = [indexes];
    }

    for (let i = 0; i < indexes.length; i += 1) {
      const index = indexes[i];

      if (index < this.nodePoints.length) {
        if (!this.selected_pts.includes(index) && index >= 0) {
          this.selected_pts.push(index);
        }
      }
    }
    this.selectedControlPoint = undefined;

    const isSelectingOnePoint = this.selected_pts.length <= 1;

    for (let i = 0; i < this.selected_pts.length; i += 1) {
      const index = this.selected_pts[i];
      const nodePoint = this.nodePoints[index];

      nodePoint.setSelected(true, isSelectingOnePoint);
    }

    this.denseGrips?.refresh();
  }

  removePtFromSelection(nodeIndex: number): void {
    const pos = this.selected_pts.indexOf(nodeIndex);

    if (pos === -1) {
      return;
    }

    const nodePoint = this.nodePoints[nodeIndex];

    nodePoint.setSelected(false);
    this.selected_pts.splice(pos, 1);

    const isSelectingOnePoint = this.selected_pts.length === 1;

    if (isSelectingOnePoint) {
      const i = this.selected_pts[0];
      const np = this.nodePoints[i];

      np.setSelected(true);
    }

    this.denseGrips?.refresh();
  }

  // Update position of all points
  update(): Path {
    const { elem } = this;

    // A final corner removal can switch from a detached source to the live segment list.
    // Both are in the same local coordinate system.
    const curve = elem.parentElement?.matches('g[data-textpath-g][transform]');

    const rendered = curve || hasRenderedTransform(elem);

    if (rendered || elem.hasAttribute('transform') || svgedit.utilities.getRotationAngle(elem)) {
      // Legacy text-on-path groups expose their painted path for direct node editing.
      const matrix: SVGMatrix = rendered ? matrixToCanvas(elem) : svgedit.math.getMatrix(elem);

      this.matrix = matrix;
      this.imatrix = matrix.inverse();
    } else {
      this.matrix = null;
      this.imatrix = null;
    }

    if (!this.denseGrips) {
      this.segs.forEach((seg, i) => {
        seg.item = this.geometry.pathSegList.getItem(i);
        seg.update();
      });
    }

    this.updateAllNodes();

    return this;
  }

  setSelectedNodeType(newNodeType: NodeLinkType): Path {
    for (let i = 0; i < this.selected_pts.length; i += 1) {
      const index = this.selected_pts[i];
      const nodePoint = this.nodePoints[index];
      const segChanges = nodePoint.setNodeType(newNodeType);

      this.applySegChanges(segChanges);
    }
    this.saveNodeTypeInfo();
    this.endChanges('Set Node Type');

    return this;
  }

  // Q segments have only one control point, noting which side it belongs to
  saveSegmentControlPointInfo(): Path {
    const segCPInfo: Record<number, number> = {};

    this.segs.forEach((seg) => {
      if (seg.type === 8) {
        const controlPoint = seg.controlPoints[0];

        if (!controlPoint?.nodePoint || !seg.startPoint) {
          return;
        }

        if (controlPoint.nodePoint.index === seg.startPoint.index) {
          segCPInfo[seg.index] = 0;
        } else {
          segCPInfo[seg.index] = 1;
        }
      }
    });
    this.elem.setAttribute('data-segInfo', JSON.stringify(segCPInfo));

    return this;
  }

  saveNodeTypeInfo(): Path {
    const nodeTypeInfo: Record<number, NodeLinkType> = {};

    this.nodePoints.forEach((nodePoint) => {
      nodeTypeInfo[nodePoint.index] = nodePoint.linkType || 0;
    });
    this.elem.setAttribute('data-nodeTypes', JSON.stringify(nodeTypeInfo));

    return this;
  }
}
