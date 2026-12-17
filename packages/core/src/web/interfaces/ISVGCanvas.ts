import type { EventEmitter } from 'events';

import type { BaseHistoryCommand } from '@core/app/svgedit/history/history';
import type { IPathActions } from '@core/app/svgedit/operations/pathActions';
import type { SelectorManager } from '@core/app/svgedit/selector';
import type textActions from '@core/app/svgedit/text/textactions';
import type { Units } from '@core/helpers/units';
import type { IBatchCommand, ICommand, IUndoManager } from '@core/interfaces/IHistory';
import type IShapeStyle from '@core/interfaces/IShapeStyle';
import type ISVGConfig from '@core/interfaces/ISVGConfig';
import type ISVGDrawing from '@core/interfaces/ISVGDrawing';

export interface IPoint {
  x: number;
  y: number;
}

export interface IRect {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface SvgStringOptions {
  canvasId?: string;
  expandDashes?: boolean;
  fixTopExpansion?: boolean;
  /** a file writer's scene: adds the file notes metadata (never with canvasId) */
  includeFileNotes?: boolean;
  /**
   * a capture taken in the background (the web draft): the pen, path node editing and a multi-selection are
   * left as they are, where an explicit save or export first puts them away (a multi-selection's members are
   * written in their layers all the same)
   */
  keepEditing?: boolean;
  signal?: AbortSignal;
  unit?: Units;
}

export type PrepareJobScene = (detached: Element) => Promise<unknown>;

export default interface ISVGCanvas {
  addCommandToHistory: (command: ICommand) => void;
  addSvgElementFromJson<T = SVGElement>(obj: { attr: any; curStyles?: boolean; element: string }): T;
  alignSelectedElements(
    type: 'b' | 'c' | 'l' | 'm' | 'r' | 't',
    relativeTo: 'largest' | 'page' | 'selected' | 'smallest',
  ): void;
  assignAttributes(element: Element, args: any): void;
  bind: (eventName: string, callback: ((win: any, elem: any) => void) | boolean) => void;
  calcElemFilledInfo: (elem: Element) => { isAllFilled: boolean; isAnyFilled: boolean };
  calcPathClosed: (elem: Element) => boolean;
  call: (eventName: string, args?: any | SVGElement[]) => void;
  changeSelectedAttribute(attr: string, val: number | string, elems?: Element[]): void;
  changeSelectedAttributeNoUndo: (attr: string, val: number | string, elems?: Element[]) => void;
  cleanupElement: (elem: SVGElement) => void;
  clear: () => void;
  clearBoundingBox: () => void;
  convertGradients: (elem: Element) => void;
  convertToNum(attr: string, val: number): number;
  convertToPath: (elem: SVGElement, isSubCmd?: boolean) => { cmd: BaseHistoryCommand; path: SVGPathElement };
  decomposePath: (elements?: SVGElement[]) => void;
  deleteSelectedElements: () => void;
  disassembleUse2Group: (
    elems?: SVGElement[],
    skipConfirm?: boolean,
    addToHistory?: boolean,
    showProgress?: boolean,
  ) => Promise<BaseHistoryCommand>;
  drawing: ISVGDrawing;
  embedImage(url: string, callback?: (dataURI: string) => void): void;
  events: EventEmitter;
  getContainer: () => SVGElement;
  getContentElem: () => SVGGElement;
  getCurrentConfig: () => ISVGConfig;
  getCurrentDrawing: () => ISVGDrawing;
  getCurrentResizeMode: () => string;
  getCurrentShape: () => IShapeStyle;
  getCurrentZoom: () => number; // New getter for current_zoom
  getHref: (elem: SVGElement) => string;
  getId: () => string;
  getImageSource: () => Promise<Record<string, ArrayBuffer>>;
  getIntersectionList: () => SVGElement[];
  getMode: () => string;
  getMouseTarget: (evt: MouseEvent, allowTempGroup?: boolean) => SVGElement;
  getNextId: () => string;
  getRefElem(refString: string): Element;
  getRoot: () => SVGSVGElement;
  getRootScreenMatrix: () => SVGMatrix;
  getRubberBox: () => SVGRectElement;
  getStarted: () => boolean;
  /**
   * @param opts.canvasId a job's scene: only that canvas's layers (and no canvas registry) of a
   * multi-canvas document; omitted for a save, which always holds the whole document
   */
  getSvgString(opts: SvgStringOptions & { expandDashes: true; prepareJobScene?: PrepareJobScene }): Promise<string>;
  getSvgString(opts: SvgStringOptions & { prepareJobScene: PrepareJobScene }): Promise<string>;
  getSvgString(opts?: SvgStringOptions): string;
  getVisibleElementsAndBBoxes: (elems?: SVGElement[]) => Array<{ bbox: IRect; elem: Element }>;
  getZoom: () => number; // Old getter for current_zoom
  groupSvgElem: (elem: SVGElement) => void;
  handleGenerateSensorArea: (evt: MouseEvent) => void;
  isElemFillable: (elem: Element) => boolean;
  makeSameSize: (axis: 'height' | 'width') => void;
  moveDownSelectedElement(): void;
  moveTopBottomSelected(direction: 'bottom' | 'top'): void;
  moveUpSelectedElement(): void;
  opacityAnimation: SVGAnimateElement;
  open: () => void;
  pathActions: IPathActions;
  prepareDividedSvg: (newDoc: Document, isCurrent: () => boolean) => Promise<void>;
  prepareSvg: (newDoc: Document) => void;
  pushGroupProperties: (g: SVGGElement, undoable: boolean) => IBatchCommand;
  randomizeIds(enableRandomization: boolean): string;
  ready: (arg0: () => void) => any;
  recalculateAllSelectedDimensions: (isSubCommand?: boolean) => IBatchCommand;
  removeUnusedDefs: () => void;
  renameCurrentLayer: (layerName: string) => void;
  reorientGrads: (elem: SVGElement, matrix: SVGMatrix) => void;
  resetCurrentDrawing: (content?: Element) => void;
  resetOrientation: (elem: SVGElement) => void;
  selectAll: () => void;
  selectorManager: SelectorManager;
  sensorAreaInfo: { dx: number; dy: number; elem: SVGElement; x: number; y: number };
  setContentElem: (content: Element) => void;
  setCurrentResizeMode: (mode: string) => void;
  setCurrentStyleProperties: (key: string, val: number | string) => void;
  setElemsFill: (elems: Element[]) => void;
  setElemsUnfill: (elems: Element[]) => void;
  setHref: (elem: SVGElement | SVGImageElement, href: string) => void;
  setLastClickPoint: (point: { x: number; y: number }) => void;
  setMode: (mode: string) => void;
  setRootScreenMatrix: (matrix: SVGMatrix) => void;
  setSvgElemPosition: (para: 'x' | 'y', val: number, elem?: SVGElement, addToHistory?: boolean) => IBatchCommand;
  setSvgElemSize: (type: 'height' | 'rx' | 'ry' | 'width', val: number, addToHistory?: boolean) => IBatchCommand | null;
  setSvgString: (content: string) => boolean;
  simplifyPath: (elements?: SVGElement[]) => void;
  spaceKey: boolean;
  svgToString(elem: Element, indent: number, units?: Units): string;
  textActions: typeof textActions;
  transformListToTransform(tlist: null | SVGTransformList, min?: number, max?: number): SVGTransform;
  undoMgr: IUndoManager;
  uniquifyElems: (elem: SVGElement) => void;
  unsafeAccess: {
    setRubberBox: (v: SVGRectElement) => void;
    setStarted: (v: boolean) => void;
  };
  updateElementColor: (elem: Element) => void;
}
