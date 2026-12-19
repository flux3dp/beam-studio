import { changeAttribute } from '@core/app/svgedit/history/changeAttribute';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { recalculateDimensions, setStartTransform } from '@core/app/svgedit/transform/recalculate';
import { getRotationAngle, setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getTransformList } from '@core/app/svgedit/transform/transformlist';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import {
  hasInlineGeometry,
  hasRenderedTransform,
  placementAttributes,
  renderedLocalMatrix,
} from '@core/app/svgedit/utils/renderedLocalMatrix';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type { IBatchCommand } from '@core/interfaces/IHistory';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { SymbolAttr } from './constants';
import { getGroupsOfInstance, getInstanceGroups, isSymbolInstance } from './getters';

const { svgedit } = window;

let svgCanvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  svgCanvas = Canvas;
});

const instanceAttrs = [SymbolAttr.instance, SymbolAttr.ref, SymbolAttr.vtOffset, SymbolAttr.slot] as const;

/** Strips the link attributes without history, for groups the caller records as a whole */
export const stripInstanceAttributes = (group: Element): void => {
  instanceAttrs.forEach((attr) => group.removeAttribute(attr));
};

/**
 * Turns one instance group into a plain group that looks the same (docs/prd/symbol.md S6). The
 * instance transform `[R][M]` would stay on a plain group the editor does not expect, so `M` is
 * pushed into the children the way any group transform is, and the rotation is put back around the
 * same center.
 */
export const unlinkInstanceGroup = (group: SVGGElement): IBatchCommand => {
  const batchCmd = new history.BatchCommand('Unlink Symbol');
  const oldAttrs: Record<string, null | string> = { transform: group.getAttribute('transform') };

  instanceAttrs.forEach((attr) => {
    oldAttrs[attr] = group.getAttribute(attr);
  });

  const tlist = getTransformList(group);

  if (tlist && tlist.numberOfItems) {
    const first = tlist.getItem(0);
    const rotation = first.type === SVGTransform.SVG_TRANSFORM_ROTATE ? first : null;
    const svgroot = document.getElementById('svgroot') as unknown as SVGSVGElement;
    let rest = svgroot.createSVGMatrix();

    for (let i = rotation ? 1 : 0; i < tlist.numberOfItems; i += 1) {
      rest = rest.multiply(tlist.getItem(i).matrix);
    }

    if (!svgedit.math.isIdentity(rest)) {
      // M has to end up in front of the child's own transform, as M·chm. recalculateDimensions does
      // not read [R][X] as R·X everywhere: a rotated group keeps [R][X] but
      // re-centers R on the mapped content center. So anything else is written as [R'][R'^-1 M chm]
      // with R' around that center, which every branch leaves as it is.
      const isTranslation = rest.a === 1 && rest.b === 0 && rest.c === 0 && rest.d === 1;

      const children = Array.from(group.children) as SVGElement[];
      const prefix = 'matrix(' + [rest.a, rest.b, rest.c, rest.d, rest.e, rest.f].join(' ') + ')';
      const frames = new Map<SVGElement, DOMMatrix>();

      // Read CSS placement before any writes to avoid a layout per child.
      for (const child of children) {
        if (child.isConnected && hasRenderedTransform(child)) frames.set(child, renderedLocalMatrix(child));
      }

      children.forEach((child) => {
        const childTlist = getTransformList(child as SVGGraphicsElement);

        if (!childTlist) return;

        const oldTransform = child.getAttribute('transform');

        const frame = frames.get(child);

        if (
          frame ||
          hasInlineGeometry(child) ||
          child.style?.getPropertyValue('rx') ||
          child.style?.getPropertyValue('ry')
        ) {
          const attrs = frame
            ? placementAttributes(child, prefix, frame)
            : { transform: (prefix + ' ' + (oldTransform || '')).trim() };
          const move = changeAttribute(child, attrs);

          if (move) batchCmd.addSubCommand(move);

          return;
        }

        setStartTransform(oldTransform);

        if (isTranslation) {
          const pushed = svgroot.createSVGTransform();

          pushed.setTranslate(rest.e, rest.f);

          // Placement is in the parent frame, before any child scale or rotation.
          if (childTlist.numberOfItems) childTlist.insertItemBefore(pushed, 0);
          else childTlist.appendItem(pushed);
        } else {
          const total = svgedit.math.matrixMultiply(rest, svgedit.math.transformListToTransform(childTlist).matrix);
          const childAngle = getRotationAngle(child as SVGElement);

          childTlist.clear();

          if (childAngle) {
            const box = getBBox(child as SVGGraphicsElement, { ignoreTransform: true });
            const center = svgedit.math.transformPoint(box.x + box.width / 2, box.y + box.height / 2, total);
            const childRotation = svgroot.createSVGTransform();

            childRotation.setRotate(childAngle, center.x, center.y);
            childTlist.appendItem(childRotation);
            childTlist.appendItem(
              svgroot.createSVGTransformFromMatrix(svgedit.math.matrixMultiply(childRotation.matrix.inverse(), total)),
            );
          } else {
            childTlist.appendItem(svgroot.createSVGTransformFromMatrix(total));
          }
        }

        const cmd = recalculateDimensions(child);

        if (cmd && !cmd.isEmpty()) {
          batchCmd.addSubCommand(cmd);
        } else if (child.getAttribute('transform') !== oldTransform) {
          // a transform it leaves as written ([R][M] of a rotated group) gives no command, and the
          // undo would put the instance transform back on top of it
          batchCmd.addSubCommand(new history.ChangeElementCommand(child, { transform: oldTransform }));
        }
      });
      setStartTransform(null);
    }

    const angle = rotation?.angle ?? 0;

    tlist.clear();
    group.removeAttribute('transform');

    // R was around M(content center), which is the center of the children now that M is in them
    if (angle) setRotationAngle(group, angle);
  }

  stripInstanceAttributes(group);
  batchCmd.addSubCommand(new history.ChangeElementCommand(group, oldAttrs));

  return batchCmd;
};

/** Unlinks every group of the instances among `elems` */
export const unlinkInstances = (elems: Element[]): IBatchCommand | null => {
  const instanceIds = new Set(elems.filter(isSymbolInstance).map((elem) => elem.getAttribute(SymbolAttr.instance)!));

  if (!instanceIds.size) return null;

  const batchCmd = new history.BatchCommand('Unlink Symbol');

  instanceIds.forEach((instanceId) => {
    getGroupsOfInstance(instanceId).forEach((group) => batchCmd.addSubCommand(unlinkInstanceGroup(group)));
  });

  return batchCmd;
};

/** Action panel / ungroup entry: unlinks the selected instances and keeps them selected */
export const unlinkSelectedSymbols = (): void => {
  const elems = selectionManager.getSelectedElements(true).filter(Boolean) as Element[];
  const cmd = unlinkInstances(elems);

  if (!cmd || cmd.isEmpty()) return;

  undoManager.addCommandToHistory(cmd);

  // the parts of an instance keep their shared group id, so they stay one cross-layer group
  if (elems.length > 1) selectionManager.multiSelect(elems as SVGElement[]);
  else selectionManager.selectOnly(elems as SVGElement[], true);

  svgCanvas.call('changed', elems);
};

/** Unlinks every instance of `defId` (the "This file" list, S12) */
export const unlinkAllInstancesOf = (defId: string): IBatchCommand | null => {
  const groups = getInstanceGroups(defId);

  if (!groups.length) return null;

  const batchCmd = new history.BatchCommand('Unlink All Symbol Instances');

  groups.forEach((group) => batchCmd.addSubCommand(unlinkInstanceGroup(group)));

  return batchCmd;
};
