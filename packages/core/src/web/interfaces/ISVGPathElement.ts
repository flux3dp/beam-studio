import type { ISVGPathSeg } from './ISVGPath';

export interface ISVGPathSegList {
  _list: ISVGPathSeg[];
  appendItem: (item: ISVGPathSeg) => void;
  clear: () => void;
  getItem: (index: number) => ISVGPathSeg;
  numberOfItems: number;
  removeItem: (index: number) => void;
  replaceItems?: (items: Map<number, ISVGPathSeg>) => void;
}

export default interface ISVGPathElement extends SVGPathElement {
  createSVGPathSegArcAbs: (
    x: number,
    y: number,
    r1: number,
    r2: number,
    angle: number,
    largeArcFlag: boolean,
    sweepFlag: boolean,
  ) => ISVGPathSeg;
  createSVGPathSegArcRel: (
    x: number,
    y: number,
    r1: number,
    r2: number,
    angle: number,
    largeArcFlag: boolean,
    sweepFlag: boolean,
  ) => ISVGPathSeg;
  createSVGPathSegClosePath: () => ISVGPathSeg;
  createSVGPathSegCurvetoCubicAbs: (
    x: number,
    y: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ) => ISVGPathSeg;
  createSVGPathSegCurvetoCubicRel: (
    x: number,
    y: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ) => ISVGPathSeg;
  createSVGPathSegCurvetoCubicSmoothAbs: (x: number, y: number, x2: number, y2: number) => ISVGPathSeg;
  createSVGPathSegCurvetoCubicSmoothRel: (x: number, y: number, x2: number, y2: number) => ISVGPathSeg;
  createSVGPathSegCurvetoQuadraticAbs: (x: number, y: number, x1: number, y1: number) => ISVGPathSeg;
  createSVGPathSegCurvetoQuadraticRel: (x: number, y: number, x1: number, y1: number) => ISVGPathSeg;
  createSVGPathSegCurvetoQuadraticSmoothAbs: (x: number, y: number) => ISVGPathSeg;
  createSVGPathSegCurvetoQuadraticSmoothRel: (x: number, y: number) => ISVGPathSeg;
  createSVGPathSegLinetoAbs: (x: number, y: number) => ISVGPathSeg;
  createSVGPathSegLinetoHorizontalAbs: (x: number) => ISVGPathSeg;
  createSVGPathSegLinetoHorizontalRel: (x: number) => ISVGPathSeg;
  createSVGPathSegLinetoRel: (x: number, y: number) => ISVGPathSeg;
  createSVGPathSegLinetoVerticalAbs: (y: number) => ISVGPathSeg;
  createSVGPathSegLinetoVerticalRel: (y: number) => ISVGPathSeg;
  createSVGPathSegMovetoAbs: (x: number, y: number) => ISVGPathSeg;
  createSVGPathSegMovetoRel: (x: number, y: number) => ISVGPathSeg;
  pathSegList: ISVGPathSegList;
}
