import { useCallback } from 'react';

import type { MenuProps } from 'antd';

import { showCanvasComparison } from '@core/app/components/dialogs/CanvasComparison';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useIsTabletOrMobile } from '@core/app/stores/screenStore';
import { moveCanvas } from '@core/app/svgedit/canvases/canvasManager';
import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import useI18n from '@core/helpers/useI18n';

import { deleteCanvasWithFeedback, duplicateCanvasWithFeedback } from './utils';

interface Options {
  /** after a canvas was deleted: the row that should take focus */
  onDeleted: (successorId: string) => void;
  onRename: (canvasId: string) => void;
}

/** The "…" menu of a canvas row */
const useCanvasMenuItems = ({ onDeleted, onRename }: Options): ((canvas: CanvasRecord) => MenuProps['items']) => {
  const lang = useI18n().beambox.right_panel.canvas_panel;
  const canvases = useCanvasesStore((state) => state.canvases);
  const activeId = useCanvasesStore((state) => state.activeCanvasId);
  const compactScreen = useIsTabletOrMobile();

  return useCallback(
    (canvas: CanvasRecord): MenuProps['items'] => {
      const index = canvases.findIndex(({ id }) => id === canvas.id);

      return [
        { key: 'rename', label: lang.rename, onClick: () => onRename(canvas.id) },
        { key: 'duplicate', label: lang.duplicate, onClick: () => duplicateCanvasWithFeedback(canvas.id) },
        ...(!compactScreen && canvas.id !== activeId
          ? [{ key: 'compare', label: lang.compare.action, onClick: () => showCanvasComparison(canvas.id) }]
          : []),
        { type: 'divider' },
        { disabled: index <= 0, key: 'move-up', label: lang.move_up, onClick: () => moveCanvas(canvas.id, index - 1) },
        {
          disabled: index >= canvases.length - 1,
          key: 'move-down',
          label: lang.move_down,
          onClick: () => moveCanvas(canvas.id, index + 1),
        },
        { type: 'divider' },
        {
          danger: true,
          disabled: canvases.length <= 1,
          key: 'delete',
          label: lang.delete,
          onClick: async () => {
            const successor = canvases[index + 1] ?? canvases[index - 1];

            if (successor && (await deleteCanvasWithFeedback(canvas.id))) onDeleted(successor.id);
          },
        },
      ];
    },
    [activeId, canvases, compactScreen, lang, onDeleted, onRename],
  );
};

export default useCanvasMenuItems;
