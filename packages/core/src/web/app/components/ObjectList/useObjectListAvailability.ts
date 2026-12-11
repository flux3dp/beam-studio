import { useEffect } from 'react';

import { useFirstProjectGuideStore } from '@core/app/components/FirstProjectGuide/store';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useI18n from '@core/helpers/useI18n';

export interface ObjectListAvailability {
  isAvailable: boolean;
  /** Why the toolbar button is unavailable, for its tooltip and accessible name */
  reason: null | string;
}

/**
 * Whether the list can open now. The first project guide owns the space beside the toolbar while it
 * is open (collapsed to Resume too), and Camera Preview takes over the canvas.
 */
export const useObjectListAvailability = (): ObjectListAvailability => {
  const { object_list: t } = useI18n();
  const isGuideOpen = useFirstProjectGuideStore((state) => state.isOpen);
  const isPreviewing = useCanvasStore((state) => state.mouseMode === 'pre_preview' || state.mouseMode === 'preview');

  if (isGuideOpen) return { isAvailable: false, reason: t.unavailable_during_guide };

  if (isPreviewing) return { isAvailable: false, reason: t.unavailable_during_preview };

  return { isAvailable: true, reason: null };
};

/**
 * Close the list when it can no longer stay open: the guide opens, Camera Preview starts, or the
 * editor leaves Draw (Path Preview, autofocus, curve engraving) or enters inner engraving. Coming
 * back does not reopen it.
 */
export const useObjectListArbitration = (): void => {
  const { isAvailable } = useObjectListAvailability();
  const isInnerEngraving = useInnerEngravingActive();
  const isOpen = useCanvasStore((state) => state.drawerMode === 'object-list');
  const isDrawing = useCanvasStore((state) => state.mode === CanvasMode.Draw);
  const mustClose = isOpen && (!isAvailable || !isDrawing || isInnerEngraving);

  useEffect(() => {
    if (mustClose) useCanvasStore.getState().setDrawerMode('none');
  }, [mustClose]);
};
