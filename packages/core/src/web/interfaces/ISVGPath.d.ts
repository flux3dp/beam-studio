import type { NodeLinkType } from '@core/app/constants/link-type-constants';

export interface ISVGPathSeg {
  _asPathString: () => string;
  angle?: number;
  clone: () => ISVGPathSeg;
  largeArcFlag?: boolean;
  pathSegType: number;
  r1?: number;
  r2?: number;
  sweepFlag?: boolean;
  toString: () => string;
  type: number;
  x: number;
  x1: number;
  x2: number;
  y: number;
  y1: number;
  y2: number;
}

export type SegmentChanges = Record<number, Partial<ISVGPathSeg>>;

export interface ISegment {
  controlPoints: ISegmentControlPoint[];
  endPoint?: IPathNodePoint;
  getNodePointAndControlPoints: () =>
    | Record<string, never>
    | {
        controlPoints: ISegmentControlPoint[];
        nodePoint: IPathNodePoint;
      };
  index: number;
  item: ISVGPathSeg;
  next?: ISegment;
  path: ISVGPath;
  prev?: ISegment;
  ptgrip?: SVGElement;
  select: (isSelected: boolean) => void;
  startPoint?: IPathNodePoint;
  type: number;
  update: () => void;
}

export interface ISegmentControlPoint {
  controlPointsLinkType: number;
  delete: () => SegmentChanges;
  elem?: SVGElement;
  hide: () => void;
  index: 1 | 2;
  isSelected: boolean;
  move: (dx: number, dy: number) => SegmentChanges;
  moveAbs: (x: number, y: number) => SegmentChanges;
  moveLinkedControlPoint: () => SegmentChanges;
  nodePoint?: IPathNodePoint;
  removeFromNodePoint: () => void;
  seg: ISegment;
  setSelected: (isSelected: boolean) => void;
  show: () => void;
  update: () => void;
  x: number;
  y: number;
}

export interface IPathNodePoint {
  addControlPoint: (point: ISegmentControlPoint) => void;
  controlPoints: ISegmentControlPoint[];
  createControlPoints: () => SegmentChanges;
  delete: () => { segChanges: SegmentChanges; segIndexToRemove: number | undefined };
  elem?: SVGElement;
  getDisplayPosition: () => { x: number; y: number };
  hide: () => void;
  index: number;
  isRound: () => boolean;
  isSelected: boolean;
  isSharp: () => boolean;
  linkType: NodeLinkType;
  move: (dx: number, dy: number) => SegmentChanges;
  mSeg?: ISegment;
  next: IPathNodePoint | null;
  nextSeg?: ISegment;
  path: ISVGPath;
  prev: IPathNodePoint | null;
  prevSeg?: ISegment;
  setHighlight: (highlight: boolean) => void;
  setMSeg: (prev: ISegment) => void;
  setNodeType: (type: NodeLinkType) => SegmentChanges;
  setPrevSeg: (prev?: ISegment) => void;
  setSelected: (isSelected: boolean, showHandles?: boolean) => void;
  show: () => void;
  update: () => void;
  x: number;
  y: number;
}

export interface ISVGPath {
  addPtsToSelection: (index: number | number[]) => void;
  addSeg: (index: number, interpolation: number) => void;
  clearSelection: () => void;
  connectNodes: (pt1: number, pt2: number) => number;
  createControlPointsAtGrip: (index: number) => void;
  disconnectNode: (index: number) => number;
  dragctrl: boolean;
  dragging: [number, number] | false;
  elem: SVGPathElement;
  endChanges: (log: string) => void;
  first_seg: ISegment | null;
  geometry: SVGPathElement;
  init: () => ISVGPath;
  matrix: null | SVGMatrix;
  moveCtrl: (x: number, y: number) => void;
  movePts: (x: number, y: number) => void;
  nodePoints: IPathNodePoint[];
  reloadGeometry: () => void;
  removePtFromSelection: (index: number) => void;
  segs: ISegment[];
  selected_pts: number[];
  selectedControlPoint?: ISegmentControlPoint;
  selectedPointIndex: number;
  show: (display: boolean) => ISVGPath;
  storeD: () => void;
  stripCurvesAtNode: (index: number) => void;
  update: () => void;
}
