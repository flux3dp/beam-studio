import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { recalculateDimensions, setStartTransform } from '@core/app/svgedit/transform/recalculate';
import { setRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getTransformList } from '@core/app/svgedit/transform/transformlist';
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
      // push M into each child the way pushGroupProperties does: [chm][chm^-1 M chm] = M chm
      Array.from(group.children).forEach((child) => {
        const childTlist = getTransformList(child as SVGGraphicsElement);

        if (!childTlist) return;

        const chm = svgedit.math.transformListToTransform(childTlist).matrix;

        setStartTransform(child.getAttribute('transform'));
        childTlist.appendItem(
          svgroot.createSVGTransformFromMatrix(svgedit.math.matrixMultiply(chm.inverse(), rest, chm)),
        );

        const cmd = recalculateDimensions(child);

        if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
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
  selectionManager.selectOnly(elems as SVGElement[], true);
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
