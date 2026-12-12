import { useEffect, useState, useSyncExternalStore } from 'react';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import { hasClipboardData } from '@core/app/svgedit/operations/clipboard';
import { useClipboardStore } from '@core/app/svgedit/operations/clipboard/useClipboardStore';
import { useWarpDraft } from '@core/app/svgedit/warp/draft';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';

import TopBarController from '../contexts/TopBarController';

import { getAvailability } from './availability';

const subscribeTitle = (notify: () => void) => {
  TopBarController.onTitleChange(notify);

  return () => TopBarController.offTitleChange(notify);
};
const isLinkedCloudFile = () => Boolean(currentFileManager.isCloudFile && currentFileManager.getPath());

export function useToolbarState() {
  const editingShape = useWarpDraft((s) => Boolean(s.draft));
  const selection = useSelectedElementStore();
  const drawing = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const pathEditing = useCanvasStore((state) => state.mouseMode === 'pathedit');
  const innerEngraving = useInnerEngravingActive();
  const { canRedo, canUndo } = useHistoryStore();
  const linkedCloudFile = useSyncExternalStore(subscribeTitle, isLinkedCloudFile);
  const version = useClipboardStore((state) => state.writeVersion);
  const [canPaste, setCanPaste] = useState(false);

  useEffect(() => {
    let request = 0;
    const refresh = async () => {
      const current = ++request;
      const available = await hasClipboardData();

      if (request === current) setCanPaste(available);
    };

    void refresh();
    window.addEventListener('focus', refresh);
    navigator.clipboard?.addEventListener?.('clipboardchange', refresh);

    return () => {
      request++;
      window.removeEventListener('focus', refresh);
      navigator.clipboard?.removeEventListener?.('clipboardchange', refresh);
    };
  }, [version]);

  return {
    available: getAvailability({
      ...selection,
      canPaste: canPaste && !editingShape,
      canRedo: canRedo || editingShape,
      canUndo: canUndo || editingShape,
      drawing,
      element: editingShape ? null : selection.selectedElement,
      innerEngraving,
      pathEditing,
    }),
    linkedCloudFile,
    single: selection.nodeType !== 'multi_select',
  };
}
