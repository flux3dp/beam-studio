/**
 * Package: svedit.select
 *
 * Licensed under the MIT License
 *
 * Copyright(c) 2010 Alexis Deveria
 * Copyright(c) 2010 Jeff Schiller
 */
import ObjectPanelController from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelController';
import { getValue } from '@core/app/components/beambox/RightPanel/DimensionPanel/utils';
import { SELECTION_COLOR } from '@core/app/constants/canvasOverlay';
import { isMobile } from '@core/app/stores/screenStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import { getMouseMode } from '../stores/canvas/utils/mouseMode';
import { getStorage } from '../stores/storageStore';

import { matrixToCanvas } from './text/curve/model';
import { getIsVertical, isFitText } from './text/textedit/getters';
import { getRotationAngle } from './transform/rotation';
import { getTransformList } from './transform/transformlist';
import { getBBox, getBBoxFromElements } from './utils/getBBox';
import { startGripShear } from './warp/gripShear';
import workareaManager from './workarea';

const { svgedit } = window;

if (!svgedit.select) {
  svgedit.select = {};
}

const { NS } = svgedit;

const canvasEventEmitter = eventEmitterFactory.createEventEmitter('canvas');

type BBox = { height: number; width: number; x: number; y: number };

let svgFactory: any;
const gripRadius = svgedit.browser.isTouch() ? 8 : 4;
const btnRadius = 12;
const btnPadding = 1;
const iconWidth = 2 * (btnRadius - btnPadding);
const rectDist = 25;
// Space kept between the dimension label and the edge of the visible canvas
const dimensionLabelMargin = 8;
const SELECTOR_MAP_RESERVE_SIZE = 5;

const init = (injectedSvgFactory: any): void => {
  svgFactory = injectedSvgFactory;
};

/**
 * Class: svgedit.select.Selector
 * Private class for DOM element selection boxes
 */
export class Selector {
  public elem: Element | null;

  public inUse!: boolean;

  public selectorGroup: SVGGElement;

  private selectorUnderlay: SVGPathElement;

  private selectorRect: SVGPathElement;

  private gripsGroup!: SVGGElement;

  private resizeGrips!: {
    e?: SVGCircleElement;
    n?: SVGCircleElement;
    ne?: SVGCircleElement;
    nw?: SVGCircleElement;
    s?: SVGCircleElement;
    se?: SVGCircleElement;
    sw?: SVGCircleElement;
    w?: SVGCircleElement;
  };

  private rotateGripConnector!: SVGLineElement;

  private rotateGripTop!: SVGCircleElement;

  private rotateGripBottom!: SVGGElement;

  private dimensionBG!: SVGRectElement;

  private dimensionInfo!: SVGTextElement;

  private shearGrips = false;
  private gripClick = 0;

  private dimension: null | { angle: number; height: number; width: number; x: number; y: number } = null;

  private isShowing!: boolean;

  /**
   *
   * @param elem DOM element associated with this selector
   * @param bbox Optional bbox to use for initialization (prevents duplicate getBBox call).
   */
  constructor(elem: Element, bbox?: BBox) {
    this.elem = elem;

    this.selectorGroup = svgFactory.createSVGElement({ attr: { id: `selectorGroup_${elem.id}` }, element: 'g' });
    this.selectorRect = svgFactory.createSVGElement({
      attr: {
        fill: 'none',
        id: `selectedBox_${elem.id}`,
        stroke: SELECTION_COLOR,
        'stroke-dasharray': '5,5',
        'stroke-width': '1',
        // need to specify this so that the rect is not selectable
        style: 'pointer-events:none',
      },
      element: 'path',
    });
    this.selectorUnderlay = svgFactory.createSVGElement({
      attr: { fill: 'none', opacity: '0.9', 'pointer-events': 'none', stroke: '#fff', 'stroke-width': '1' },
      element: 'path',
    });
    this.selectorGroup.append(this.selectorUnderlay, this.selectorRect);

    this.reset(elem, bbox);
  }

  generateGripGroup() {
    this.gripsGroup = document.createElementNS(NS.SVG, 'g') as unknown as SVGGElement;
    // this.selectorParentGroup.appendChild(this.gripsGroup);
    this.resizeGrips = {
      e: undefined,
      n: undefined,
      ne: undefined,
      nw: undefined,
      s: undefined,
      se: undefined,
      sw: undefined,
      w: undefined,
    };

    const dirs = Object.keys(this.resizeGrips) as Array<'e' | 'n' | 'ne' | 'nw' | 's' | 'se' | 'sw' | 'w'>;

    for (const dir of dirs) {
      const grip = document.createElementNS(NS.SVG, 'circle') as unknown as SVGCircleElement;

      grip.setAttribute('id', `selectorGrip_resize_${dir}`);
      grip.setAttribute('r', gripRadius.toString());
      grip.setAttribute('fill', '#fff');
      grip.setAttribute('stroke', SELECTION_COLOR);
      grip.setAttribute('stroke-width', '2');
      grip.setAttribute('style', `cursor:${dir}-resize`);
      grip.setAttribute('pointer-events', 'all');

      // jQuery Data for svgCanvas mouse event
      grip.addEventListener('pointerdown', (e) => {
        if (!this.shearGrips || !this.elem) return;

        const opposite = { e: 'w', n: 's', s: 'n', w: 'e' } as const;
        const other = opposite[dir as keyof typeof opposite];

        if (other) startGripShear(e, this.elem as SVGElement, grip, this.resizeGrips[other]!);
      });
      $.data(grip, 'dir', dir);
      $.data(grip, 'type', 'resize');

      this.gripsGroup.appendChild(grip);
      this.resizeGrips[dir] = grip;
    }

    this.rotateGripConnector = document.createElementNS(NS.SVG, 'line') as unknown as SVGLineElement;
    this.rotateGripConnector.setAttribute('id', 'selectorGrip_rotateconnector');
    this.rotateGripConnector.setAttribute('stroke', SELECTION_COLOR);
    this.rotateGripConnector.setAttribute('stroke-width', '1');
    this.rotateGripConnector.setAttribute('class', 'hidden-mobile');
    this.gripsGroup.appendChild(this.rotateGripConnector);

    this.rotateGripTop = document.createElementNS(NS.SVG, 'circle') as unknown as SVGCircleElement;
    this.rotateGripTop.setAttribute('id', 'selectorGrip_rotate');
    this.rotateGripTop.setAttribute('r', gripRadius.toString());
    this.rotateGripTop.setAttribute('fill', SELECTION_COLOR);
    this.rotateGripTop.setAttribute('stroke', '#fff');
    this.rotateGripTop.setAttribute('stroke-width', '1.5');
    this.rotateGripTop.setAttribute('style', `cursor:url(core-img/rotate.png) 12 12, auto;`);
    this.rotateGripTop.setAttribute('class', 'hidden-mobile');
    this.gripsGroup.appendChild(this.rotateGripTop);
    $.data(this.rotateGripTop, 'type', 'rotate');
    this.rotateGripTop.setAttribute('data-angleOffset', '90');

    this.rotateGripBottom = document.createElementNS(NS.SVG, 'g') as unknown as SVGGElement;
    this.rotateGripBottom.setAttribute('id', 'selectorGrip_rotate_bottom');
    this.rotateGripBottom.innerHTML = `
      <circle cx="${btnRadius}" cy="${btnRadius}" r="${btnRadius}" fill="transparent"/>
      <circle cx="${btnRadius}" cy="${btnRadius}" r="${btnRadius - 0.75}" fill="white"
        stroke="${SELECTION_COLOR}" stroke-width="1.5" pointer-events="none"/>
      <image href="img/icon-rotate.svg" x="${btnPadding}" y="${btnPadding}"
        width="${iconWidth}" height="${iconWidth}"/>`;
    this.rotateGripBottom.setAttribute('class', 'hidden-desktop');
    this.gripsGroup.appendChild(this.rotateGripBottom);

    const rotBtn = this.rotateGripBottom.querySelector('circle')!;

    $.data(rotBtn, 'type', 'rotate');
    rotBtn.setAttribute('data-angleOffset', '-90');

    const rotIcon = this.rotateGripBottom.querySelector('image')!;

    $.data(rotIcon, 'type', 'rotate');
    rotIcon.setAttribute('data-angleOffset', '-90');

    this.dimensionBG = document.createElementNS(NS.SVG, 'rect') as unknown as SVGRectElement;
    this.dimensionBG.setAttribute('id', 'selectorGrip_dimension_bg');
    this.dimensionBG.setAttribute('rx', '6');
    this.dimensionBG.setAttribute('fill', 'black');
    this.dimensionBG.setAttribute('class', 'hidden-desktop');
    this.gripsGroup.appendChild(this.dimensionBG);

    this.dimensionInfo = document.createElementNS(NS.SVG, 'text') as unknown as SVGTextElement;
    this.dimensionInfo.setAttribute('id', 'selectorGrip_dimension_info');
    this.dimensionInfo.setAttribute('text-anchor', 'middle');
    this.dimensionInfo.setAttribute('dominant-baseline', 'middle');
    this.dimensionInfo.setAttribute('fill', 'white');
    this.dimensionInfo.setAttribute('class', 'hidden-desktop');
    this.gripsGroup.appendChild(this.dimensionInfo);
  }

  reset(elem: Element, bbox?: BBox) {
    this.gripClick++;
    this.shearGrips = false;
    this.inUse = true;
    this.elem = elem;
    this.calculateDimension(bbox);
    this.selectorRect.setAttribute('id', `selectedBox_${elem.id}`);
    this.selectorGroup.setAttribute('id', `selectorGroup_${elem.id}`);
  }

  resize(bbox?: BBox) {
    if (!this.isShowing) return;

    this.calculateDimension(bbox);
    this.applyDimensions();
  }

  /**
   * Calculate the selector to match the element's size
   * @param bbox Optional bbox to use for resize (prevents duplicate getBBox call).
   */
  calculateDimension(bbox?: BBox) {
    const elem = this.elem as SVGGraphicsElement;
    const currentZoom = workareaManager.zoomRatio;
    const { tagName } = elem;

    // In edit mode the selector belongs to the inner text, but the transform
    // stays on its curve group. The overlay is in canvas coordinates.
    const curve = tagName === 'text' ? elem.closest<SVGGElement>('g[data-textpath-g]') : null;
    let m = curve ? matrixToCanvas(elem) : svgedit.math.transformListToTransform(getTransformList(elem)).matrix;

    // This should probably be handled somewhere else, but for now
    // it keeps the selection box correctly positioned when zoomed
    m.e *= currentZoom;
    m.f *= currentZoom;

    let elemBBox = bbox || getBBox(elem, { ignoreTransform: true });

    const hiddenGuide = elem.hasAttribute('data-textpath-g') && elem.querySelector(':scope > path[display="none"]');

    if (tagName === 'g' && !$.data(elem, 'gsvg') && !hiddenGuide) {
      // The bbox for a group does not include stroke vals, so we
      // get the bbox based on its children.
      const strokedBBox = getBBoxFromElements(Array.from(elem.childNodes) as SVGGraphicsElement[], {
        ignoreRotation: false,
        withStroke: true,
      });

      if (strokedBBox) {
        elemBBox = strokedBBox;
      }
    }

    if (!elemBBox) {
      console.warn('Selector Resize without bbox', elem, elemBBox);
      this.dimension = null;

      return;
    }

    const { height, width, x, y } = elemBBox;

    let transformedBBox = svgedit.math.transformBox(
      x * currentZoom,
      y * currentZoom,
      width * currentZoom,
      height * currentZoom,
      m,
    );
    let { aabox } = transformedBBox;

    const angle = getRotationAngle(curve ?? elem);

    if (angle) {
      const cx = aabox.x + aabox.width / 2;
      const cy = aabox.y + aabox.height / 2;
      // now if the shape is rotated, un-rotate it
      const rot = svgFactory.svgRoot().createSVGTransform();

      rot.setRotate(-angle, cx, cy);
      m = curve ? DOMMatrix.fromMatrix(rot.matrix).multiply(m) : rot.matrix.multiply(m);
      transformedBBox = svgedit.math.transformBox(
        x * currentZoom,
        y * currentZoom,
        width * currentZoom,
        height * currentZoom,
        m,
      );
      aabox = transformedBBox.aabox;
    }

    this.dimension = {
      angle,
      height: aabox.height,
      width: aabox.width,
      x: aabox.x,
      y: aabox.y,
    };
  }

  show(show: boolean, showGrips = true) {
    const { elem } = this;
    const display = show && elem ? 'inline' : 'none';

    this.selectorGroup.setAttribute('display', display);

    if (show && elem) {
      if (!this.gripsGroup) this.generateGripGroup();

      if (showGrips) {
        if (this.gripsGroup.parentNode !== this.selectorGroup) {
          this.selectorGroup.appendChild(this.gripsGroup);
        }

        this.applyDimensions();
      } else {
        this.gripsGroup.remove();
      }

      this.isShowing = true;
    } else if (this.gripsGroup) {
      this.gripsGroup.remove();
      this.isShowing = false;
    }
  }

  applyDimensions() {
    if (!this.dimension) return;

    const { angle, height, width, x, y } = this.dimension;
    const cx = x + width / 2;
    const cy = y + height / 2;
    const dStr = `M${x},${y}L${x + width},${y}L${x + width},${y + height}L${x},${y + height}z`;

    this.selectorUnderlay.setAttribute('d', dStr);
    this.selectorRect.setAttribute('d', dStr);

    if (getMouseMode() === 'preview_color') {
      this.gripsGroup.setAttribute('display', 'none');

      return;
    }

    this.gripsGroup.removeAttribute('display');

    const xform = angle ? `rotate(${angle} ${cx} ${cy})` : '';

    this.selectorGroup.setAttribute('transform', xform);

    const positionMap = {
      e: [x + width, cy],
      n: [cx, y],
      ne: [x + width, y],
      nw: [x, y],
      s: [cx, y + height],
      se: [x + width, y + height],
      sw: [x, y + height],
      w: [x, cy],
    };
    const dirs = Object.keys(positionMap) as Array<'e' | 'n' | 'ne' | 'nw' | 's' | 'se' | 'sw' | 'w'>;

    for (const dir of dirs) {
      this.resizeGrips[dir]?.setAttribute('cx', positionMap[dir][0].toString());
      this.resizeGrips[dir]?.setAttribute('cy', positionMap[dir][1].toString());
      this.resizeGrips[dir]?.removeAttribute('display');
    }

    this.updateFitTextGripVisibility();

    if (isMobile()) {
      const rotX = cx - btnRadius;
      const rotY = y + height + 2 * gripRadius;

      this.rotateGripBottom.setAttribute(
        'transform',
        `translate(${rotX} ${rotY}) rotate(${-angle} ${btnRadius} ${btnRadius})`,
      );
      this.updateDimensionInfo();
    } else {
      this.rotateGripConnector.setAttribute('x1', cx.toString());
      this.rotateGripConnector.setAttribute('x2', cx.toString());
      this.rotateGripConnector.setAttribute('y1', y.toString());
      this.rotateGripConnector.setAttribute('y2', (y - 5 * gripRadius).toString());
      this.rotateGripTop.setAttribute('cx', cx.toString());
      this.rotateGripTop.setAttribute('cy', (y - 5 * gripRadius).toString());
    }

    this.updateGripCursors();
  }

  private updateFitTextGripVisibility() {
    const { elem } = this;

    if (!elem) return;

    const fitTextElems = [elem, ...elem.querySelectorAll('text')].filter((e) => isFitText(e)) as SVGTextElement[];

    if (fitTextElems.length === 0) return;

    let hideEW = false;
    let hideNS = false;

    for (const ft of fitTextElems) {
      if (hideEW && hideNS) break;

      if (getIsVertical(ft)) {
        hideEW = true;
      } else {
        hideNS = true;
      }
    }

    if (hideEW) {
      this.resizeGrips.e?.setAttribute('display', 'none');
      this.resizeGrips.w?.setAttribute('display', 'none');
    }

    if (hideNS) {
      this.resizeGrips.n?.setAttribute('display', 'none');
      this.resizeGrips.s?.setAttribute('display', 'none');
    }
  }

  updateDimensionInfo() {
    const { angle, height, width, x, y } = this.dimension!;
    const elemDimension = ObjectPanelController.getDimensionValues();
    let newContent = '';

    if (getMouseMode() === 'rotate') {
      const elemAngle = +angle.toFixed(1);

      newContent = `${elemAngle}&deg;`;
    } else {
      const useInch = getStorage('isInch');
      const unit = useInch ? 'in' : 'mm';
      const displayUnit = useInch ? 'inch' : 'mm';
      const elemW =
        getValue(elemDimension, 'w', { allowUndefined: true, unit }) ??
        getValue(elemDimension, 'rx', { allowUndefined: true, unit });
      const elemH =
        getValue(elemDimension, 'h', { allowUndefined: true, unit }) ??
        getValue(elemDimension, 'ry', { allowUndefined: true, unit });

      if (Boolean(elemH) && Boolean(elemW)) {
        newContent = `${+elemW.toFixed(1)}\u00A0${displayUnit} × ${+elemH.toFixed(1)}\u00A0${displayUnit}`;
      }
    }

    this.dimensionInfo.innerHTML = newContent;

    if (newContent) {
      const cx = x + width / 2;
      const cy = y + height / 2;
      let step = Math.round(angle / 90);

      if (step < 0) step += 4;

      let rectCx = cx;
      let rectCy = y - rectDist;
      let rotate = 0;
      const textBBox = getBBox(this.dimensionInfo, { ignoreTransform: true });
      const rectW = textBBox.width + 16;
      const rectH = textBBox.height + 8;

      switch (step) {
        case 1:
          rectCx = x - rectDist;
          rectCy = cy;
          rotate = 270;
          break;
        case 2:
          rectCx = cx;
          rectCy = y + height + 2 * gripRadius + 2 * btnRadius + rectDist;
          rotate = 180;
          break;
        case 3:
          rectCx = x + width + rectDist;
          rectCy = cy;
          rotate = 90;
          break;
        default:
          break;
      }

      ({ rectCx, rectCy } = this.keepDimensionLabelInView(rectCx, rectCy, rectW, rectH, rotate));

      this.dimensionInfo.setAttribute('x', rectCx.toString());
      this.dimensionInfo.setAttribute('y', rectCy.toString());
      this.dimensionInfo.setAttribute('transform', `rotate(${rotate} ${rectCx} ${rectCy})`);
      this.dimensionBG.setAttribute('x', (rectCx - rectW / 2).toString());
      this.dimensionBG.setAttribute('y', (rectCy - rectH / 2).toString());
      this.dimensionBG.setAttribute('width', rectW.toString());
      this.dimensionBG.setAttribute('height', rectH.toString());
      this.dimensionBG.setAttribute('transform', `rotate(${rotate} ${rectCx} ${rectCy})`);
    } else {
      this.dimensionBG.setAttribute('width', '0');
    }
  }

  /**
   * Shift the dimension label along the object's edge so that it is not cut off by the left or right
   * side of the visible canvas. The label always reads horizontally on screen, so only the horizontal
   * overflow is corrected; a label that already fits stays where it is.
   */
  private keepDimensionLabelInView(
    rectCx: number,
    rectCy: number,
    rectW: number,
    rectH: number,
    rotate: number,
  ): { rectCx: number; rectCy: number } {
    const workareaElem = document.getElementById('workarea');
    const ctm = this.gripsGroup.getScreenCTM?.();

    if (!workareaElem || !ctm) return { rectCx, rectCy };

    const { left, right } = workareaElem.getBoundingClientRect();
    const isQuarterTurn = rotate === 90 || rotate === 270;
    const halfW = (isQuarterTurn ? rectH : rectW) / 2;
    const halfH = (isQuarterTurn ? rectW : rectH) / 2;
    const screenXs = [-1, 1].flatMap((sx) =>
      [-1, 1].map((sy) => ctm.a * (rectCx + sx * halfW) + ctm.c * (rectCy + sy * halfH) + ctm.e),
    );
    const minX = Math.min(...screenXs);
    const maxX = Math.max(...screenXs);
    let dx = 0;

    if (minX < left + dimensionLabelMargin) dx = left + dimensionLabelMargin - minX;
    else if (maxX > right - dimensionLabelMargin) dx = right - dimensionLabelMargin - maxX;

    if (dx === 0) return { rectCx, rectCy };

    // Move along the label's long side: local x for a level label, local y for one turned a quarter
    const screenXPerUnit = isQuarterTurn ? ctm.c : ctm.a;

    if (Math.abs(screenXPerUnit) < 1e-6) return { rectCx, rectCy };

    const shift = dx / screenXPerUnit;

    return isQuarterTurn ? { rectCx, rectCy: rectCy + shift } : { rectCx: rectCx + shift, rectCy };
  }

  setShearGrips(active: boolean) {
    this.shearGrips = active;
    this.applyDimensions();
  }

  cancelGripClick() {
    this.gripClick++;
  }

  async toggleShearGrips() {
    const click = ++this.gripClick;
    const elem = this.elem as SVGElement;

    // The browser delivers dblclick after the second release. Keep its existing edit action.
    await new Promise((resolve) => setTimeout(resolve, 280));

    if (!elem || click !== this.gripClick || this.elem !== elem || getMouseMode() !== 'select') return;

    if (!this.shearGrips) {
      try {
        const { prepareScene } = await import('./warp/scene');

        await prepareScene(elem);
      } catch {
        return;
      }
    }

    if (click !== this.gripClick || this.elem !== elem || !this.inUse || getMouseMode() !== 'select') return;

    this.setShearGrips(!this.shearGrips);
  }

  updateGripCursors() {
    const { angle } = this.dimension!;
    let step = Math.round(angle / 45);

    if (step < 0) step += 8;

    const directionMap = {
      e: 3,
      n: 1,
      ne: 2,
      nw: 0,
      s: 5,
      se: 4,
      sw: 6,
      w: 7,
    };
    const cursorMap = {
      0: 'nwse',
      1: 'ns',
      2: 'nesw',
      3: 'ew',
    };
    const dirs = Object.keys(this.resizeGrips) as Array<'e' | 'n' | 'ne' | 'nw' | 's' | 'se' | 'sw' | 'w'>;

    for (const dir of dirs) {
      const cursorDir = cursorMap[((directionMap[dir] + step) % 4) as keyof typeof cursorMap];

      const grip = this.resizeGrips[dir]!;
      const rotating = this.shearGrips && dir.length === 2;
      const type = this.shearGrips ? (rotating ? 'rotate' : 'shear') : 'resize';

      $.data(grip, 'type', type);
      grip.setAttribute('id', `selectorGrip_${type}_${dir}`);
      grip.setAttribute('fill', this.shearGrips ? SELECTION_COLOR : '#fff');

      if (rotating) {
        const { height, width } = this.dimension!;
        const offset =
          (Math.atan2(dir.startsWith('n') ? height : -height, dir.endsWith('w') ? width : -width) * 180) / Math.PI;

        grip.setAttribute('data-angleOffset', String(offset));
      }

      const cursor = rotating
        ? 'url(core-img/rotate.png) 12 12, auto'
        : this.shearGrips
          ? `${cursorMap[((directionMap[dir] + step + 2) % 4) as keyof typeof cursorMap]}-resize`
          : `${cursorDir}-resize`;

      grip.style.cursor = cursor;
    }
  }

  cleanUp() {
    this.selectorGroup.remove();
  }
}

svgedit.select.Selector = Selector;

export class SelectorManager {
  public selectorParentGroup!: SVGGElement;

  private isZoomUpdatePending = false;

  private rubberBandBox: null | SVGRectElement = null;

  private selectorMap: { [id: string]: Selector } = {};

  constructor() {
    this.initGroup();
    canvasEventEmitter.on('zoom-changed', this.handleZoomChanged);
  }

  private handleZoomChanged = (): void => {
    if (this.isZoomUpdatePending) return;

    this.isZoomUpdatePending = true;
    queueMicrotask(() => {
      this.isZoomUpdatePending = false;
      this.handleZoomChange();
    });
  };

  initGroup(): void {
    if (this.selectorParentGroup) {
      this.selectorParentGroup.remove();
    }

    this.selectorParentGroup = document.createElementNS(NS.SVG, 'g') as unknown as SVGGElement;
    this.selectorParentGroup.setAttribute('id', 'selectorParentGroup');

    svgFactory.svgRoot().appendChild(this.selectorParentGroup);

    this.selectorMap = {};
    this.rubberBandBox?.remove();
    this.rubberBandBox = null;
  }

  handleZoomChange(): void {
    const svgcontent = document.getElementById('svgcontent');

    if (!svgcontent) return;

    const x = svgcontent.getAttribute('x');
    const y = svgcontent.getAttribute('y');

    this.selectorParentGroup.setAttribute('transform', `translate(${x},${y})`);

    const selectors = Object.values(this.selectorMap);

    selectors.forEach((selector) => {
      if (selector.inUse) selector.resize();
    });
  }

  resizeSelectors(elems: Element[]): void {
    for (let i = 0; i < elems.length; i += 1) {
      const elem = elems[i];

      if (this.selectorMap[elem.id] && this.selectorMap[elem.id].inUse) {
        this.selectorMap[elem.id].resize();
      }
    }
  }

  requestSelector(elem: Element, bbox?: BBox): null | Selector {
    if (!elem) return null;

    if (this.selectorMap[elem.id] && this.selectorMap[elem.id].inUse) {
      return this.selectorMap[elem.id];
    }

    const ids = Object.keys(this.selectorMap);

    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i];
      const selector = this.selectorMap[id];

      if (!selector.inUse) {
        delete this.selectorMap[id];
        selector.reset(elem, bbox);
        selector.show(true);
        this.selectorMap[elem.id] = selector;

        return selector;
      }
    }

    const selector = new Selector(elem, bbox);

    this.selectorParentGroup.appendChild(selector.selectorGroup);
    this.selectorMap[elem.id] = selector;

    return selector;
  }

  releaseSelectors(): void {
    Object.keys(this.selectorMap).forEach((id) => {
      this.selectorMap[id].cleanUp();
    });
    this.selectorMap = {};
  }

  releaseSelector(elem: Element): void {
    if (!elem) return;

    const selector = this.selectorMap[elem.id];

    if (selector && selector.inUse) {
      const selectorMapSize = Object.keys(this.selectorMap).length;

      if (selectorMapSize <= SELECTOR_MAP_RESERVE_SIZE) {
        selector.inUse = false;
        selector.elem = null;
        selector.show(false);
      } else {
        delete this.selectorMap[elem.id];
        selector.cleanUp();
      }
    }
  }

  getRubberBandBox() {
    if (!this.rubberBandBox) {
      this.rubberBandBox = document.createElementNS(NS.SVG, 'rect') as unknown as SVGRectElement;
      this.rubberBandBox.setAttribute('id', 'selectorRubberBand');
      this.rubberBandBox.setAttribute('stroke', SELECTION_COLOR);
      this.rubberBandBox.setAttribute('stroke-width', '1');
      this.rubberBandBox.setAttribute('shape-rendering', 'crispEdges');
      this.rubberBandBox.setAttribute('fill', SELECTION_COLOR);
      this.rubberBandBox.setAttribute('fill-opacity', '0.15');
      this.rubberBandBox.setAttribute('display', 'none');
      this.rubberBandBox.setAttribute(
        'style',
        'pointer-events:none;will-change: transform, x, y, width, height, scroll-position;',
      );
      this.selectorParentGroup.appendChild(this.rubberBandBox);
    }

    return this.rubberBandBox;
  }
}

svgedit.select.SelectorManager = SelectorManager;

let selectorManagerSingleton: SelectorManager;
const getSelectorManager = (): SelectorManager => {
  if (!selectorManagerSingleton) {
    selectorManagerSingleton = new SelectorManager();
  }

  return selectorManagerSingleton;
};

svgedit.select.getSelectorManager = getSelectorManager;

export default {
  getSelectorManager,
  init,
};

export const resizeSelector = (element: Element) => {
  const selectorManager = getSelectorManager();

  selectorManager.requestSelector(element)?.resize();
};
