import { releaseBitmaps } from '@core/app/svgedit/bitmapInstances/changes';
import { BatchCommand, InsertElementCommand, RemoveElementCommand } from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import selectionManager from '@core/app/svgedit/selection';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import type { Scene } from './scene';

let canvas: ISVGCanvas;

getSVGAsync(({ Canvas }) => {
  canvas = Canvas;
});

export function commit(scene: Scene, revision: number, keepShearGrips = false) {
  if (
    revision !== undoManager.getRevision() ||
    !scene.selected.isConnected ||
    !selectionManager.getSelectedElements().includes(scene.selected) ||
    scene.roots.some((root) => !root.isConnected)
  ) {
    throw new Error('Selection changed');
  }

  selectionManager.clearSelection(true); // Restores tempgroup members to their own layers and z-order.

  const batch = new BatchCommand('Transform shape');

  for (const [index, original] of scene.roots.entries()) {
    const replacement = scene.templates[index];
    const remove = new RemoveElementCommand(original, original.nextSibling, original.parentNode!);

    original.replaceWith(replacement);
    batch.addSubCommand(remove);
    batch.addSubCommand(new InsertElementCommand(replacement));
    for (const el of [replacement, ...replacement.querySelectorAll<SVGElement>('path,image,g')]) {
      if (!el.id) el.id = canvas.getNextId();

      el.addEventListener('mouseover', canvas.handleGenerateSensorArea);
      el.addEventListener('mouseleave', canvas.handleGenerateSensorArea);
    }
  }
  releaseBitmaps(scene.roots, batch);
  undoManager.addCommandToHistory(batch);
  selectionManager.multiSelect(scene.templates);

  if (keepShearGrips) {
    const selected = selectionManager.getSelectedElements()[0];

    if (selected) canvas.selectorManager.requestSelector(selected)?.setShearGrips(true);
  }

  canvas.call('changed', scene.templates);
}
