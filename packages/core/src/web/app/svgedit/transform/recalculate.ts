/**
 * Recalculate - Simplifies SVG element transforms by absorbing translate/scale into
 * element attributes, leaving only rotation (or [R][M] when absorption is not possible).
 *
 * Licensed under the MIT License
 */

import NS from '@core/app/constants/namespaces';
import { isBitmapUse } from '@core/app/svgedit/bitmapInstances/model';
import { BatchCommand, ChangeElementCommand } from '@core/app/svgedit/history/history';

import changeAttribute from '../history/changeAttribute';
import { isSymbolInstance } from '../symbolDef/getters';
import { guideFrame, updateGuideFrame } from '../text/curve/model';
import { getBBox } from '../utils/getBBox';
import {
  hasInlineGeometry,
  hasRenderedTransform,
  placementAttributes,
  renderedLocalMatrix,
} from '../utils/renderedLocalMatrix';
import { cornerAttribute } from '../vertexCorners/model';

import { remapElement } from './coords';
import { getRotationAngle } from './rotation';
import { getTransformList } from './transformlist';

const { svgedit } = window;
const isNegligible = (n: number): boolean => Math.abs(n) < 1e-7;

let startTransform: null | string = null;

export const getStartTransform = (): null | string => startTransform;

export const setStartTransform = (transform: null | string): void => {
  startTransform = transform;
};

/**
 * Updates a <clipPath>'s values based on the given translation of an element
 */
export const updateClipPath = (attr: string, tx: number, ty: number): void => {
  const refElem = svgedit.utilities.getRefElem(attr);
  const path = refElem.firstChild;
  const cpXform = getTransformList(path);
  const svgroot = document.getElementById('svgroot') as unknown as SVGSVGElement;
  const newxlate = svgroot.createSVGTransform();

  newxlate.setTranslate(tx, ty);
  cpXform!.appendItem(newxlate);
  recalculateDimensions(path);
};

// Helper: get multiple attributes as an object
const getAttrs = (el: Element, attrs: string[]): Record<string, string> => {
  const result: Record<string, string> = {};

  for (const attr of attrs) {
    result[attr] = el.getAttribute(attr) ?? '';
  }

  return result;
};

// Helper: insert rotation transform at the front of a transform list
const insertRotation = (tlist: SVGTransformList, rot: SVGTransform): void => {
  if (tlist.numberOfItems) {
    tlist.insertItemBefore(rot, 0);
  } else {
    tlist.appendItem(rot);
  }
};

// Only a rotation needs a pivot. Measuring every unrotated child between SVG writes
// forces synchronous layout repeatedly when moving or duplicating a selection.
const extractRotation = (selected: SVGElement, tlist: SVGTransformList) => {
  const angle = getRotationAngle(selected);

  if (!angle) return null;

  const box = getBBox(selected, { ignoreTransform: true });
  let oldCenter = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const transformedCenter = () =>
    svgedit.math.transformPoint(oldCenter.x, oldCenter.y, svgedit.math.transformListToTransform(tlist).matrix);
  const newCenterWithRotate = transformedCenter();
  let oldRotateMatrix: DOMMatrix | undefined;
  let movingRotation = false;

  for (let i = 0; i < tlist.numberOfItems; ++i) {
    const xform = tlist.getItem(i);

    if (xform.type === 4) {
      movingRotation = i === 1 && tlist.getItem(0).type === 2 && selected.tagName !== 'text';
      oldRotateMatrix = xform.matrix;
      tlist.removeItem(i);
      break;
    }
  }

  const newCenter = transformedCenter();
  const last = tlist.numberOfItems ? tlist.getItem(tlist.numberOfItems - 1) : null;

  // In Beam Studio the original pivot includes the trailing matrix, if present.
  if (last?.type === 1) oldCenter = svgedit.math.transformPoint(oldCenter.x, oldCenter.y, last.matrix);

  return { angle, movingRotation, newCenter, newCenterWithRotate, oldCenter, oldRotateMatrix };
};

// Helper: remap tspan children for text elements
const remapTspanChildren = (
  selected: Element,
  matrix: DOMMatrix,
  batchCmd: InstanceType<typeof BatchCommand>,
): void => {
  const children = selected.childNodes;
  let c = children.length;

  while (c--) {
    const child = children.item(c) as Element;

    if (child.tagName === 'tspan') {
      // Missing positions continue the previous glyph run. Assigning a zero
      // would restart an inline word at the SVG origin.
      const x = child.getAttribute('x');
      const y = child.getAttribute('y');

      if (x === null && y === null) continue;

      const tspanChanges: Record<string, string> = {};

      if (x !== null) tspanChanges.x = x;

      if (y !== null) tspanChanges.y = y;

      const orig = { ...tspanChanges };

      remapElement(child, tspanChanges, matrix);
      batchCmd.addSubCommand(new ChangeElementCommand(child, orig));
    }
  }
};

// A textPath gets both its advance and its orientation from its local guide.
// Distributing scale into the path alone causes the glyphs to reflow on mouseup.
// Leave one editable rotation followed by a single affine map for the next grip.
function recalculateTextCurve(group: SVGGElement, list: SVGTransformList, root: SVGSVGElement) {
  if (!list.numberOfItems) return null;

  const angle = getRotationAngle(group);
  const current = svgedit.math.transformListToTransform(list).matrix as DOMMatrix;
  let matrix = current;

  if (angle) {
    const { height, width, x, y } = getBBox(group, { ignoreTransform: true });
    const center = svgedit.math.transformPoint(x + width / 2, y + height / 2, matrix);
    const rotation = root.createSVGTransform();

    rotation.setRotate(angle, center.x, center.y);
    matrix = rotation.matrix.inverse().multiply(matrix);
    list.initialize(rotation);
  } else {
    list.clear();
  }

  if (!svgedit.math.isIdentity(matrix)) list.appendItem(root.createSVGTransformFromMatrix(matrix));

  if (!list.numberOfItems) group.removeAttribute('transform');

  if ((group.getAttribute('transform') || '') === (startTransform || '')) return null;

  const command = new BatchCommand('Transform');
  const frame = group.getAttribute(guideFrame);

  updateGuideFrame(group, startTransform, current);
  command.addSubCommand(new ChangeElementCommand(group, { [guideFrame]: frame, transform: startTransform }));

  return command;
}

/**
 * A symbol instance keeps its transform on itself instead of pushing it into its children: the
 * children are rebuilt from the definition on every apply, so the transform is the only place the
 * instance placement can live (docs/prd/symbol.md §5.2).
 *
 * The list is reduced to `[R][M]`: `R` is the rotation the editor reads and edits (the first rotate
 * of the list, around the transformed bbox center, as `setRotationAngle` places it) and `M` is
 * everything else, so `R·M` equals the whole list. A rotation fixes its own center, so the center is
 * the content center mapped by the whole list.
 */
const recalculateSymbolInstance = (
  selected: SVGGElement,
  tlist: SVGTransformList,
  svgroot: SVGSVGElement,
): InstanceType<typeof BatchCommand> | null => {
  const initialTransform = startTransform ?? '';

  if (tlist.numberOfItems === 0) {
    selected.removeAttribute('transform');

    return null;
  }

  const angle = getRotationAngle(selected);
  const total = svgedit.math.transformListToTransform(tlist).matrix as DOMMatrix;

  tlist.clear();

  let rest = total;

  if (angle) {
    const box = getBBox(selected, { ignoreTransform: true });
    const center = svgedit.math.transformPoint(box.x + box.width / 2, box.y + box.height / 2, total);
    const rotation = svgroot.createSVGTransform();

    rotation.setRotate(angle, center.x, center.y);
    rest = svgedit.math.matrixMultiply(rotation.matrix.inverse(), total);
    tlist.appendItem(rotation);
  }

  if (!svgedit.math.isIdentity(rest)) tlist.appendItem(svgroot.createSVGTransformFromMatrix(rest));

  if (tlist.numberOfItems === 0) selected.removeAttribute('transform');

  if ((selected.getAttribute('transform') ?? '') === initialTransform) return null;

  const batchCmd = new BatchCommand('Transform');

  batchCmd.addSubCommand(new ChangeElementCommand(selected, { transform: initialTransform }));

  return batchCmd;
};

/**
 * Decides the course of action based on the element's transform list.
 * Absorbs translate/scale into element attributes, keeping only rotation.
 *
 * @returns Undo command object with the resulting change, or null
 */
export const recalculateDimensions = (selected: Element): InstanceType<typeof BatchCommand> | null => {
  if (selected == null) return null;

  // Firefox Issue - 1081
  if (selected.nodeName === 'svg' && navigator.userAgent.includes('Firefox/20')) return null;

  const svgroot = document.getElementById('svgroot') as unknown as SVGSVGElement;
  const tlist = getTransformList(selected as SVGGraphicsElement);

  if (!tlist) return null;

  if (isSymbolInstance(selected)) return recalculateSymbolInstance(selected, tlist, svgroot);

  if (selected.getAttribute('data-textpath-g') === '1') {
    return recalculateTextCurve(selected as SVGGElement, tlist, svgroot);
  }

  if (selected.getAttribute('data-textpath') === '1') {
    selected.removeAttribute('x');
    selected.setAttribute('transform', '');
    selected.removeAttribute('transform');
    tlist.clear();

    return null;
  }

  // Remove unnecessary transforms
  if (tlist.numberOfItems > 0) {
    let k = tlist.numberOfItems;

    while (k--) {
      const xform = tlist.getItem(k);

      if (xform.type === 0) {
        tlist.removeItem(k);
      } else if (xform.type === 1) {
        if (svgedit.math.isIdentity(xform.matrix)) {
          tlist.removeItem(k);
        } else if (
          xform.matrix.a === 1 &&
          isNegligible(xform.matrix.b) &&
          isNegligible(xform.matrix.c) &&
          xform.matrix.d === 1
        ) {
          const { e, f } = xform.matrix;
          const translate = svgroot.createSVGTransform();

          translate.setTranslate(e, f);
          tlist.replaceItem(translate, k);
        }
      } else if (xform.type === 4 && xform.angle === 0) {
        tlist.removeItem(k);
      }
    }

    if (selected.tagName !== 'text' && (selected.tagName !== 'use' || isBitmapUse(selected))) {
      if (tlist.numberOfItems === 1 && getRotationAngle(selected as SVGElement)) return null;
    }
  }

  // If this element had no transforms, we are done
  if (tlist.numberOfItems === 0) {
    selected.setAttribute('transform', '');
    selected.removeAttribute('transform');

    return null;
  }

  // Combine adjacent matrix transforms
  {
    let k = tlist.numberOfItems;
    const mxs: Array<[DOMMatrix, number]> = [];

    while (k--) {
      const xform = tlist.getItem(k);

      if (xform.type === 1) {
        mxs.push([xform.matrix, k]);
      } else if (mxs.length) {
        break;
      }
    }

    if (mxs.length === 2) {
      const mNew = svgroot.createSVGTransformFromMatrix(svgedit.math.matrixMultiply(mxs[1][0], mxs[0][0]));

      tlist.removeItem(mxs[0][1]);
      tlist.removeItem(mxs[1][1]);
      tlist.insertItemBefore(mNew, mxs[1][1]);
    }

    // Combine matrix + translate
    const n = tlist.numberOfItems;

    if (n >= 2 && tlist.getItem(n - 2).type === 1 && tlist.getItem(n - 1).type === 2) {
      const mt = svgroot.createSVGTransform();
      const combined = svgedit.math.matrixMultiply(tlist.getItem(n - 2).matrix, tlist.getItem(n - 1).matrix);

      mt.setMatrix(combined);
      tlist.removeItem(n - 2);
      tlist.removeItem(n - 2);
      tlist.appendItem(mt);
    }
  }

  // If it still has a single [M] or [R][M], return null (prevents BatchCommand from being returned)
  switch (selected.tagName) {
    case 'line':
    case 'polyline':
    case 'polygon':
    case 'path':
    case 'g':
      break;
    default:
      if (tlist.numberOfItems === 1 && tlist.getItem(0).type === 1) {
        const matrix = tlist.getItem(0).matrix;

        if (!isNegligible(matrix.b) || !isNegligible(matrix.c)) {
          return null;
        }
      }
  }

  // Grouped SVG element
  const $ = (window as any).jQuery || (window as any).$;
  const gsvg = $ ? $(selected).data('gsvg') : null;

  const batchCmd = new BatchCommand('Transform');

  // Store initial values that will be affected by reducing the transform list
  let changes: Record<string, any> = {};
  let initial: null | Record<string, any> = null;
  let attrs: string[] = [];

  switch (isBitmapUse(selected) ? 'image' : selected.tagName) {
    case 'line':
      attrs = ['x1', 'y1', 'x2', 'y2'];
      break;
    case 'circle':
      attrs = ['cx', 'cy', 'r'];
      break;
    case 'ellipse':
      attrs = ['cx', 'cy', 'rx', 'ry'];
      break;
    case 'foreignObject':
    case 'rect':
    case 'image':
      attrs = ['width', 'height', 'x', 'y'];
      break;
    case 'use':
    case 'text':
    case 'tspan':
      attrs = ['x', 'y'];
      break;
    case 'polygon':
    case 'polyline': {
      initial = {};
      initial.points = selected.getAttribute('points');

      const list = (selected as SVGPolygonElement).points;
      const len = list.numberOfItems;

      changes.points = Array.from({ length: len }).map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < len; ++i) {
        const pt = list.getItem(i);

        changes.points[i] = { x: pt.x, y: pt.y };
      }

      const cx = selected.getAttribute('cx');
      const cy = selected.getAttribute('cy');

      if (cx) {
        initial.cx = cx;
        changes.cx = svgedit.units.convertToNum('cx', cx);
      }

      if (cy) {
        initial.cy = cy;
        changes.cy = svgedit.units.convertToNum('cy', cy);
      }

      break;
    }
    case 'path':
      initial = {};

      if (selected.hasAttribute(cornerAttribute)) initial[cornerAttribute] = selected.getAttribute(cornerAttribute);

      initial.d = selected.getAttribute('d');
      changes.d = selected.getAttribute('d');
      break;
  }

  if (attrs.length) {
    changes = getAttrs(selected, attrs);
    for (const [attr, val] of Object.entries(changes)) {
      changes[attr] = svgedit.units.convertToNum(attr, val);
    }
  } else if (gsvg) {
    changes = {
      x: gsvg.getAttribute('x') || 0,
      y: gsvg.getAttribute('y') || 0,
    };
  }

  // If we haven't created an initial array in polygon/polyline/path, make a copy
  if (initial == null) {
    initial = { ...changes };
    for (const [attr, val] of Object.entries(initial)) {
      initial[attr] = svgedit.units.convertToNum(attr, val);
    }
  }

  if (selected.tagName === 'rect' && (selected.hasAttribute('rx') || selected.hasAttribute('ry'))) {
    initial.rx = selected.getAttribute('rx');
    initial.ry = selected.getAttribute('ry');
  }

  initial.transform = startTransform || '';

  // GROUP HANDLING
  if ((selected.tagName === 'g' && !gsvg) || selected.tagName === 'a') {
    const box = getBBox(selected as SVGGraphicsElement, { ignoreTransform: true });
    const oldCenter = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    let newCenter = svgedit.math.transformPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
      svgedit.math.transformListToTransform(tlist).matrix,
    );
    let m = svgroot.createSVGMatrix();

    // Temporarily strip off the rotate and save the old center
    const gAngle = getRotationAngle(selected as SVGElement);
    let rotationIndex = 0;

    if (gAngle) {
      const a = (gAngle * Math.PI) / 180;
      const s = Math.abs(a) > 1.0e-10 ? Math.sin(a) / (1 - Math.cos(a)) : 2 / a;

      for (let i = 0; i < tlist.numberOfItems; ++i) {
        const xform = tlist.getItem(i);

        if (xform.type === 4) {
          const rm = xform.matrix;

          oldCenter.y = (s * rm.e + rm.f) / 2;
          oldCenter.x = (rm.e - s * rm.f) / 2;
          rotationIndex = i;
          tlist.removeItem(i);
          break;
        }
      }
    }

    let tx = 0;
    let ty = 0;
    let operation = 0;
    const N = tlist.numberOfItems;
    const first_m = N ? tlist.getItem(0).matrix : null;

    // Scale: [T][S][-T]
    if (
      N >= 3 &&
      tlist.getItem(N - 2).type === 3 &&
      tlist.getItem(N - 3).type === 2 &&
      tlist.getItem(N - 1).type === 2
    ) {
      operation = 3;

      const tm = tlist.getItem(N - 3).matrix;
      const sm = tlist.getItem(N - 2).matrix;
      const tmn = tlist.getItem(N - 1).matrix;
      let groupMatrix: DOMMatrix | undefined;
      // Collect the CSS and explicit-pivot frames together, before changing
      // any sibling. Attribute-only artwork needs no layout reads.
      const frames = new Map<SVGElement, DOMMatrix>();

      for (const item of selected.children) {
        if (!item.hasAttribute('style') && !item.hasAttribute('transform-origin')) continue;

        if (!(item instanceof SVGGraphicsElement) || !item.isConnected || !hasRenderedTransform(item)) continue;

        try {
          frames.set(item, renderedLocalMatrix(item));
        } catch {
          // Fall back to the original SVG transform list for singular frames.
        }
      }

      const children = selected.childNodes;
      let c = children.length;

      while (c--) {
        const child = children.item(c) as Element;

        tx = 0;
        ty = 0;

        if (child.nodeType === 1) {
          const childTlist = getTransformList(child as SVGGraphicsElement);

          if (!childTlist) continue;

          const graphic = child as SVGElement;
          const frame = frames.get(graphic);

          if (frame || hasInlineGeometry(graphic)) {
            const local = frame ?? svgedit.math.transformListToTransform(childTlist).matrix;
            const combined = svgedit.math.matrixMultiply(tm, sm, tmn, local);
            const command = changeAttribute(graphic, placementAttributes(graphic, '', combined));

            if (command) batchCmd.addSubCommand(command);

            continue;
          }

          let r: null | { angle: number; center: { x: number; y: number } } = null;

          if (childTlist.numberOfItems > 0) {
            const t0 = childTlist.getItem(0);

            if (t0.type === 4) {
              const { a, b, e, f } = t0.matrix;
              const x = (a * e + b * f - e) / (2 * a - 2);
              const y = (b * e - a * f + f) / (2 - 2 * a);

              r = { angle: t0.angle, center: { x, y } };
            }
          }

          m = svgedit.math.transformListToTransform(childTlist).matrix;

          const childAngle = getRotationAngle(child as SVGElement);
          const oldStartTransform = startTransform;

          startTransform = child.getAttribute('transform');

          // A circle has only one radius. Keep a nonuniform group scale as an
          // affine transform so both axes survive the resize and its undo.
          if (child.tagName === 'circle' && !isNegligible(Math.abs(sm.a) - Math.abs(sm.d))) {
            const combined = svgedit.math.matrixMultiply(tm, sm, tmn, m);

            childTlist.clear();
            childTlist.appendItem(svgroot.createSVGTransformFromMatrix(combined));
            batchCmd.addSubCommand(new ChangeElementCommand(child, { transform: startTransform }));
            startTransform = oldStartTransform;
            continue;
          }

          if (childAngle || m.b || m.c || svgedit.math.hasMatrixTransform(childTlist)) {
            const e2t = svgroot.createSVGTransform();

            if (r) {
              const newCenter = svgedit.math.transformPoint(
                r.center.x,
                r.center.y,
                (groupMatrix ??= svgedit.math.transformListToTransform(tlist).matrix),
              );
              const rotationBack = svgroot.createSVGTransform();

              rotationBack.setRotate(-r.angle, newCenter.x, newCenter.y);
              e2t.setMatrix(svgedit.math.matrixMultiply(rotationBack.matrix, tm, sm, tmn, m));

              const rotation = svgroot.createSVGTransform();

              rotation.setRotate(r.angle, newCenter.x, newCenter.y);
              childTlist.clear();
              childTlist.appendItem(rotation);
            } else {
              e2t.setMatrix(svgedit.math.matrixMultiply(tm, sm, tmn, m));
              childTlist.clear();
            }

            childTlist.appendItem(e2t);

            // Baking this shear into a rotated path would leave empty corners
            // in its local box. SVG groups include those corners when measuring
            // their children. Keep the original geometry and one affine map.
            if (
              r &&
              child.tagName === 'path' &&
              !child.hasAttribute(cornerAttribute) &&
              (!isNegligible(e2t.matrix.b) || !isNegligible(e2t.matrix.c))
            ) {
              batchCmd.addSubCommand(new ChangeElementCommand(child, { transform: startTransform }));
              startTransform = oldStartTransform;
              continue;
            }
          } else {
            // Axis scales commute, but their origin is a point in the parent's
            // frame. Include the child's translation when mapping it locally.
            const x = m.a ? (tm.e - m.e) / m.a : tm.e;
            const y = m.d ? (tm.f - m.f) / m.d : tm.f;
            const translateOrigin = svgroot.createSVGTransform();
            const scale = svgroot.createSVGTransform();
            const translateBack = svgroot.createSVGTransform();

            translateOrigin.setTranslate(-x, -y);
            scale.setScale(sm.a, sm.d);
            translateBack.setTranslate(x, y);
            childTlist.appendItem(translateBack);
            childTlist.appendItem(scale);
            childTlist.appendItem(translateOrigin);
          }

          const cmd = recalculateDimensions(child);

          if (cmd && !cmd.isEmpty()) {
            batchCmd.addSubCommand(cmd);
          } else if (!cmd && (child.getAttribute('transform') || '') !== (startTransform || '')) {
            // A rotated child cannot take a one-axis scale into its attributes: the matrix stays in
            // its transform and no command comes back, so the change is recorded here.
            batchCmd.addSubCommand(new ChangeElementCommand(child, { transform: startTransform }));
          }

          startTransform = oldStartTransform;
        }
      }
      tlist.removeItem(N - 1);
      tlist.removeItem(N - 2);
      tlist.removeItem(N - 3);
    } else if (N >= 3 && tlist.getItem(N - 1).type === 1) {
      operation = 3;
      m = svgedit.math.transformListToTransform(tlist).matrix;

      const e2t = svgroot.createSVGTransform();

      e2t.setMatrix(m);
      tlist.clear();
      tlist.appendItem(e2t);
    } else if (N > 0 && tlist.getItem(0).type === 2 && (N <= 2 || tlist.getItem(1).type !== 3)) {
      // Translate: [T1][M] → [M][T2]
      operation = 2;

      const T_M = svgedit.math.transformListToTransform(tlist).matrix;

      tlist.removeItem(0);

      const M_inv = svgedit.math.transformListToTransform(tlist).matrix.inverse();
      const M2 = svgedit.math.matrixMultiply(M_inv, T_M);

      tx = M2.e;
      ty = M2.f;

      if (tx !== 0 || ty !== 0) {
        const children = selected.childNodes;
        let c = children.length;

        while (c--) {
          const child = children.item(c) as Element;

          if (child.nodeType === 1) {
            const oldStartTransform = startTransform;

            startTransform = child.getAttribute('transform');

            const childTlist = getTransformList(child as SVGGraphicsElement);

            if (childTlist) {
              const newxlate = svgroot.createSVGTransform();

              newxlate.setTranslate(tx, ty);

              if (childTlist.numberOfItems) {
                childTlist.insertItemBefore(newxlate, 0);
              } else {
                childTlist.appendItem(newxlate);
              }

              if (hasInlineGeometry(child as SVGElement)) {
                // CSS coordinates override attributes. Retain the translation
                // in the matrix rather than writing an ineffective cx or x.
                const matrix = svgedit.math.transformListToTransform(childTlist).matrix;

                childTlist.clear();
                childTlist.appendItem(svgroot.createSVGTransformFromMatrix(matrix));
                batchCmd.addSubCommand(new ChangeElementCommand(child, { transform: startTransform }));
              } else {
                const cmd = recalculateDimensions(child);

                if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
              }

              // Impose reverse translate on <use> elements referencing this child
              const uses = selected.getElementsByTagNameNS(NS.SVG, 'use');
              const href = `#${child.id}`;
              let u = uses.length;

              while (u--) {
                const useElem = uses.item(u)!;

                if (href === svgedit.utilities.getHref(useElem)) {
                  const usexlate = svgroot.createSVGTransform();

                  usexlate.setTranslate(-tx, -ty);
                  getTransformList(useElem as unknown as SVGGraphicsElement)!.insertItemBefore(usexlate, 0);

                  const cmd = recalculateDimensions(useElem);

                  if (cmd && !cmd.isEmpty()) {
                    batchCmd.addSubCommand(cmd);
                  }
                }
              }
              startTransform = oldStartTransform;
            }
          }
        }
      }
    } else if (N === 1 && tlist.getItem(0).type === 1 && !gAngle) {
      // Matrix imposition from parent group
      operation = 1;
      m = tlist.getItem(0).matrix;

      const children = selected.childNodes;
      let c = children.length;

      while (c--) {
        const child = children.item(c) as Element;

        if (child.nodeType === 1) {
          const oldStartTransform = startTransform;

          startTransform = child.getAttribute('transform');

          const childTlist = getTransformList(child as SVGGraphicsElement);

          if (!childTlist) continue;

          const em = svgedit.math.matrixMultiply(m, svgedit.math.transformListToTransform(childTlist).matrix);
          const e2m = svgroot.createSVGTransform();

          e2m.setMatrix(em);
          childTlist.clear();
          childTlist.appendItem(e2m);

          const cmd = recalculateDimensions(child);

          if (cmd && !cmd.isEmpty()) {
            batchCmd.addSubCommand(cmd);
          }

          startTransform = oldStartTransform;

          // Convert stroke width
          const sw = child.getAttribute('stroke-width');

          if (child.getAttribute('stroke') !== 'none' && sw && !Number.isNaN(Number(sw))) {
            const avg = (Math.abs(em.a) + Math.abs(em.d)) / 2;

            child.setAttribute('stroke-width', String(Number(sw) * avg));
          }
        }
      }
      tlist.clear();
    } else if (N > 1) {
      // Concat all transforms and pass down
      const concatM = svgedit.math.transformListToTransform(tlist).matrix;
      const children = selected.childNodes;
      let c = children.length;

      while (c--) {
        const child = children.item(c) as Element;

        if (child.nodeType === 1) {
          const oldStartTransform = startTransform;

          startTransform = child.getAttribute('transform');

          const childTlist = getTransformList(child as SVGGraphicsElement);

          if (!childTlist) continue;

          const em = svgroot.createSVGTransform();

          em.setMatrix(concatM);

          if (childTlist.numberOfItems) {
            childTlist.insertItemBefore(em, 0);
          } else {
            childTlist.appendItem(em);
          }

          const cmd = recalculateDimensions(child);

          if (cmd && !cmd.isEmpty()) {
            batchCmd.addSubCommand(cmd);
          }

          startTransform = oldStartTransform;
        }
      }
      tlist.clear();
    } else {
      // Just a rotate
      if (gAngle) {
        const newRot = svgroot.createSVGTransform();

        newRot.setRotate(gAngle, newCenter.x, newCenter.y);
        insertRotation(tlist, newRot);
      }

      if (tlist.numberOfItems === 0) {
        selected.removeAttribute('transform');
      }

      return null;
    }

    // Post-processing: re-insert rotation at the correct center
    if (operation === 2) {
      if (gAngle) {
        newCenter = {
          x: oldCenter.x + first_m!.e,
          y: oldCenter.y + first_m!.f,
        };

        const newRot = svgroot.createSVGTransform();

        newRot.setRotate(gAngle, newCenter.x, newCenter.y);

        // The leading move was absorbed by the children. Preserve the
        // rotation's order relative to any earlier imported translations.
        if (rotationIndex > 1) tlist.insertItemBefore(newRot, rotationIndex - 1);
        else insertRotation(tlist, newRot);
      }
    } else if (operation === 3) {
      m = svgedit.math.transformListToTransform(tlist).matrix;

      const roldt = svgroot.createSVGTransform();

      roldt.setRotate(gAngle, oldCenter.x, oldCenter.y);

      const rold = roldt.matrix;
      const rnew = svgroot.createSVGTransform();

      rnew.setRotate(gAngle, newCenter.x, newCenter.y);

      const rnewInv = rnew.matrix.inverse();
      const mInv = m.inverse();
      const extrat = svgedit.math.matrixMultiply(mInv, rnewInv, rold, m);

      tx = extrat.e;
      ty = extrat.f;

      if (tx !== 0 || ty !== 0) {
        const children = selected.childNodes;
        let c = children.length;

        while (c--) {
          const child = children.item(c) as Element;

          if (child.nodeType === 1) {
            const oldStartTransform = startTransform;

            startTransform = child.getAttribute('transform');

            const childTlist = getTransformList(child as SVGGraphicsElement);

            if (!childTlist) continue;

            const newxlate = svgroot.createSVGTransform();

            newxlate.setTranslate(tx, ty);

            if (childTlist.numberOfItems) {
              childTlist.insertItemBefore(newxlate, 0);
            } else {
              childTlist.appendItem(newxlate);
            }

            const cmd = recalculateDimensions(child);

            if (cmd && !cmd.isEmpty()) {
              batchCmd.addSubCommand(cmd);
            }

            startTransform = oldStartTransform;
          }
        }
      }

      if (gAngle) {
        insertRotation(tlist, rnew);
      }
    }
  } else if (selected.tagName?.toLowerCase?.() === 'clippath') {
    // Combine all transforms into a single matrix
    const transformList = getTransformList(selected as SVGGraphicsElement);

    if (transformList) {
      const matrix = svgedit.math.transformListToTransform(transformList).matrix;

      transformList.clear();

      const newTransform = svgroot.createSVGTransform();

      newTransform.setMatrix(matrix);
      transformList.appendItem(newTransform);
    }
  } else {
    // NON-GROUP ELEMENT HANDLING
    let m = svgroot.createSVGMatrix();
    const rotation = extractRotation(selected as SVGElement, tlist);

    // Operation classification: 2=translate, 3=scale, 4=rotate, 1=matrix absorption
    let operation = 0;
    const N = tlist.numberOfItems;

    // Handle userSpaceOnUse gradients
    if (!svgedit.browser.isWebkit()) {
      const fill = selected.getAttribute('fill');

      if (fill && fill.indexOf('url(') === 0) {
        const paint = svgedit.utilities.getRefElem(fill);
        let type = 'pattern';

        if (paint.tagName !== type) type = 'gradient';

        const attrVal = paint.getAttribute(`${type}Units`);

        if (attrVal === 'userSpaceOnUse') {
          m = svgedit.math.transformListToTransform(tlist).matrix;

          const gtlist = getTransformList(paint);
          const gmatrix = svgedit.math.transformListToTransform(gtlist).matrix;

          m = svgedit.math.matrixMultiply(m, gmatrix);

          const mStr = `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].join(',')})`;

          paint.setAttribute(`${type}Transform`, mStr);
        }
      }
    }

    // Scale: [M][T][S][T] pattern
    if (
      N >= 3 &&
      tlist.getItem(N - 2).type === 3 &&
      tlist.getItem(N - 3).type === 2 &&
      tlist.getItem(N - 1).type === 2
    ) {
      operation = 3;
      m = svgedit.math.transformListToTransform(tlist, N - 3, N - 1).matrix;
      tlist.removeItem(N - 1);
      tlist.removeItem(N - 2);
      tlist.removeItem(N - 3);
    } else if (N === 4 && tlist.getItem(N - 1).type === 1) {
      // Skewed element resize: [T][S][-T][M]
      operation = 3;
      m = svgedit.math.transformListToTransform(tlist).matrix;

      const e2t = svgroot.createSVGTransform();

      e2t.setMatrix(m);
      tlist.clear();
      tlist.appendItem(e2t);
      m = svgroot.createSVGMatrix();
    } else if (N > 0 && tlist.getItem(0).type === 2 && (N <= 2 || tlist.getItem(1).type !== 3)) {
      // Translate: [T1][M] → [M][T2]
      operation = 2;

      const oldxlate = tlist.getItem(0).matrix;
      const meq = svgedit.math.transformListToTransform(tlist, 1).matrix;
      const meqInv = meq.inverse();

      m = svgedit.math.matrixMultiply(meqInv, oldxlate, meq);

      // Recenter the rotation at the visible center. Account for any
      // displacement in the child's remaining coordinate system.
      if (rotation?.movingRotation) {
        const dx = rotation.newCenterWithRotate.x - rotation.newCenter.x;
        const dy = rotation.newCenterWithRotate.y - rotation.newCenter.y;

        m.e += meqInv.a * dx + meqInv.c * dy;
        m.f += meqInv.b * dx + meqInv.d * dy;
      }

      tlist.removeItem(0);
    } else if (N >= 1 && tlist.getItem(0).type === 1) {
      // Matrix imposition: simplify if possible
      const matrix = svgedit.math.transformListToTransform(tlist).matrix;

      if (['line', 'path', 'polygon', 'polyline'].includes(selected.tagName)) {
        // Absorb matrix into point-based element attributes
        m = svgedit.math.transformListToTransform(tlist).matrix;

        if (selected.tagName === 'line') {
          changes = getAttrs(selected, ['x1', 'y1', 'x2', 'y2']);
        } else if (selected.tagName === 'path') {
          changes.d = selected.getAttribute('d');
        } else {
          // polyline or polygon
          changes.points = selected.getAttribute('points');

          if (changes.points) {
            const list = (selected as SVGPolygonElement).points;
            const len = list.numberOfItems;

            changes.points = Array.from({ length: len }).map(() => ({ x: 0, y: 0 }));
            for (let i = 0; i < len; ++i) {
              const pt = list.getItem(i);

              changes.points[i] = { x: pt.x, y: pt.y };
            }
          }
        }

        operation = 1;
        tlist.clear();
      } else if (isNegligible(matrix.b) && isNegligible(matrix.c)) {
        operation = 3;
        m = matrix;
        tlist.removeItem(0);
      }
    }

    // Operation 0 → 4: rotation only (no absorption possible)
    if (operation === 0) {
      operation = 4;

      if (rotation) {
        const { angle, newCenterWithRotate, oldRotateMatrix } = rotation;
        const newRot = svgroot.createSVGTransform();

        if (selected.tagName === 'text') {
          // Text: remap element and tspans through extrat
          const curM = svgedit.math.transformListToTransform(tlist).matrix;

          newRot.setRotate(angle, newCenterWithRotate.x, newCenterWithRotate.y);

          const extrat = svgedit.math.matrixMultiply(curM.inverse(), newRot.matrix.inverse(), oldRotateMatrix, curM);

          remapTspanChildren(selected, extrat, batchCmd);
          remapElement(selected, changes, extrat);
        } else {
          // Non-text: adjust M so [R_new][M'] = [R_old][M] => M' = R_new^-1 * R_old * M
          const curM = svgedit.math.transformListToTransform(tlist).matrix;

          newRot.setRotate(angle, newCenterWithRotate.x, newCenterWithRotate.y);

          const mPrime = svgedit.math.matrixMultiply(newRot.matrix.inverse(), oldRotateMatrix, curM);

          tlist.clear();

          const newM = svgroot.createSVGTransform();

          newM.setMatrix(mPrime);
          tlist.appendItem(newM);
        }

        insertRotation(tlist, newRot);
      }

      if (tlist.numberOfItems === 0) {
        selected.removeAttribute('transform');
      }

      return null;
    }

    // Remap element attributes through the matrix
    if (operation === 1 || operation === 2 || operation === 3) {
      remapElement(selected, changes, m);
    }

    // Post-processing: re-insert rotation at the correct center
    if (operation === 2) {
      if (rotation) {
        const { angle, oldCenter } = rotation;
        const newCenter =
          !tlist.numberOfItems && selected.tagName !== 'text'
            ? { x: oldCenter.x + m.e, y: oldCenter.y + m.f }
            : rotation.movingRotation
              ? rotation.newCenterWithRotate
              : rotation.newCenter;
        const newRot = svgroot.createSVGTransform();

        newRot.setRotate(angle, newCenter.x, newCenter.y);
        insertRotation(tlist, newRot);
      }

      // Translate tspan children for text elements
      if (selected.tagName === 'text') {
        remapTspanChildren(selected, m, batchCmd);
      }
    } else if (operation === 1 && rotation) {
      // Point-based element with rotation: absorb M, re-insert R at new center
      const { angle, newCenterWithRotate, oldCenter, oldRotateMatrix } = rotation;
      const rold =
        oldRotateMatrix ||
        (() => {
          const roldt = svgroot.createSVGTransform();

          roldt.setRotate(angle, oldCenter.x, oldCenter.y);

          return roldt.matrix;
        })();
      const rnew = svgroot.createSVGTransform();

      rnew.setRotate(angle, newCenterWithRotate.x, newCenterWithRotate.y);

      const extrat = svgedit.math.matrixMultiply(rnew.matrix.inverse(), rold);

      remapElement(selected, changes, extrat);
      insertRotation(tlist, rnew);
    } else if (operation === 3 && rotation) {
      // Scale with rotation: [Rold][M][T][S][-T] → [Rnew][M][Tr]
      const { angle, newCenterWithRotate, oldCenter, oldRotateMatrix } = rotation;
      const curM = svgedit.math.transformListToTransform(tlist).matrix;
      const roldt = svgroot.createSVGTransform();

      roldt.setRotate(angle, oldCenter.x, oldCenter.y);

      const rold = oldRotateMatrix || roldt.matrix;
      const rnew = svgroot.createSVGTransform();

      rnew.setRotate(angle, newCenterWithRotate.x, newCenterWithRotate.y);

      const rnewInv = rnew.matrix.inverse();
      const mInv = curM.inverse();
      const extrat = svgedit.math.matrixMultiply(mInv, rnewInv, rold, curM);

      if (selected.tagName === 'text') {
        remapTspanChildren(selected, extrat, batchCmd);
      }

      remapElement(selected, changes, extrat);
      insertRotation(tlist, rnew);
    }
  }

  // Clean up empty transform list
  if (tlist.numberOfItems === 0) {
    selected.removeAttribute('transform');
  }

  if (!selected.getAttribute('data-tempgroup')) {
    batchCmd.addSubCommand(new ChangeElementCommand(selected, initial!));
  }

  return batchCmd;
};
