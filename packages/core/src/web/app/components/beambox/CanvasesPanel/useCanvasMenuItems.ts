import { useCallback } from 'react';

import type { MenuProps } from 'antd';

import { craftLabel, openCraft, useRequest } from '@core/app/components/CraftTools/store';
import { showCanvasComparison } from '@core/app/components/dialogs/CanvasComparison';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useIsMobile, useIsTabletOrMobile } from '@core/app/stores/screenStore';
import { isCanvasSwitchLocked } from '@core/app/svgedit/canvases/canvasLock';
import { moveCanvas } from '@core/app/svgedit/canvases/canvasManager';
import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';
import { isLaserOutputLayer } from '@core/app/svgedit/commonLine/eligibility';
import layerManager from '@core/app/svgedit/layer/layerManager';
import selectionManager from '@core/app/svgedit/selection';
import { useIsSymbolEditing } from '@core/app/svgedit/symbolDef/editMode/store';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useI18n from '@core/helpers/useI18n';

import { closeCanvasChooser } from './chooserStore';
import { deleteCanvasWithFeedback, duplicateCanvasWithFeedback, switchCanvasWithFeedback } from './utils';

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
  const mobile = useIsMobile();
  const innerEngraving = useInnerEngravingActive();
  const editing = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const editingSymbol = useIsSymbolEditing();
  const workshopOpen = useRequest((state) => Boolean(state.tool));
  const showTools = editing && !mobile && !innerEngraving;

  return useCallback(
    (canvas: CanvasRecord): MenuProps['items'] => {
      const index = canvases.findIndex(({ id }) => id === canvas.id);

      const tools: MenuProps['items'] = [];

      if (showTools && layerManager.getCanvasLayers(canvas.id).some((layer) => isLaserOutputLayer(layer.getGroup()))) {
        for (const tool of ['slots', 'inspect'] as const) {
          tools.push({
            disabled: workshopOpen || isCanvasSwitchLocked(),
            key: tool,
            label: craftLabel(tool),
            onClick: () => {
              if (!switchCanvasWithFeedback(canvas.id) || isCanvasSwitchLocked()) return;

              // Canvas tools start with the whole drawing, even if an object was selected.
              selectionManager.clearSelection();
              closeCanvasChooser();
              document.getElementById('active-canvas-chip')?.focus({ preventScroll: true });
              openCraft(tool);
            },
          });
        }

        tools.push({ type: 'divider' });
      }

      return [
        { disabled: editingSymbol, key: 'rename', label: lang.rename, onClick: () => onRename(canvas.id) },
        {
          disabled: editingSymbol,
          key: 'duplicate',
          label: lang.duplicate,
          onClick: () => duplicateCanvasWithFeedback(canvas.id),
        },
        ...(!compactScreen && canvas.id !== activeId
          ? [{ key: 'compare', label: lang.compare.action, onClick: () => showCanvasComparison(canvas.id) }]
          : []),
        { type: 'divider' },
        ...tools,
        {
          disabled: editingSymbol || index <= 0,
          key: 'move-up',
          label: lang.move_up,
          onClick: () => moveCanvas(canvas.id, index - 1),
        },
        {
          disabled: editingSymbol || index >= canvases.length - 1,
          key: 'move-down',
          label: lang.move_down,
          onClick: () => moveCanvas(canvas.id, index + 1),
        },
        { type: 'divider' },
        {
          danger: true,
          disabled: editingSymbol || canvases.length <= 1,
          key: 'delete',
          label: lang.delete,
          onClick: async () => {
            const successor = canvases[index + 1] ?? canvases[index - 1];

            if (successor && (await deleteCanvasWithFeedback(canvas.id))) onDeleted(successor.id);
          },
        },
      ];
    },
    [activeId, canvases, compactScreen, editingSymbol, lang, onDeleted, onRename, showTools, workshopOpen],
  );
};

export default useCanvasMenuItems;
