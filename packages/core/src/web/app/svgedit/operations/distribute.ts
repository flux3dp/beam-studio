import type { IBatchCommand } from '@core/interfaces/IHistory';

import { splitIntoUnits } from '../group/crossLayerGroup';
import history from '../history/history';
import undoManager from '../history/undoManager';
import selectionManager from '../selection';
import { getBBoxFromElements } from '../utils/getBBox';

import { moveElements } from './move';

/**
 * Spaces the centers of the selected objects evenly along the axis. The members of one cross-layer
 * group are one object here.
 */
export const distributeSelectedElements = (axis: 'x' | 'y', isSubCmd = false): IBatchCommand | undefined => {
  const selectedElements = selectionManager.getSelectedElements(true);
  const units = splitIntoUnits(selectedElements).map((elems) => {
    // with rotation, as align does: the center of a group is that of the frame the user sees
    const bbox = getBBoxFromElements(elems as unknown as SVGGraphicsElement[], {
      ignoreRotation: false,
      useShapeBounds: true,
    });

    return { center: axis === 'x' ? bbox.x + bbox.width / 2 : bbox.y + bbox.height / 2, elems };
  });
  const len = units.length;

  units.sort((a, b) => a.center - b.center);

  const min = units[0]?.center;
  const max = units[len - 1]?.center;

  if (len < 3 || max === min) {
    selectionManager.tempGroupSelectedElements();

    return;
  }

  const batchCmd = new history.BatchCommand(axis === 'x' ? 'Dist Hori' : 'Dist Verti');
  const step = (max - min) / (len - 1);

  for (let i = 1; i < len - 1; i++) {
    const { center, elems } = units[i];
    const delta = Array(elems.length).fill(min + step * i - center);
    const zero = Array(elems.length).fill(0);
    const cmd = moveElements(axis === 'x' ? delta : zero, axis === 'x' ? zero : delta, elems, false);

    if (cmd && !cmd.isEmpty()) batchCmd.addSubCommand(cmd);
  }

  if (!batchCmd.isEmpty() && !isSubCmd) undoManager.addCommandToHistory(batchCmd);

  selectionManager.tempGroupSelectedElements();

  return batchCmd;
};
