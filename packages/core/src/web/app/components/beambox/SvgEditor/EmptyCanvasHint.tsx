import React, { use } from 'react';

import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { DialogContext } from '@core/app/contexts/DialogContext';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useFreshDocumentStore } from '@core/app/svgedit/freshDocumentStore';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import useI18n from '@core/helpers/useI18n';

import styles from './EmptyCanvasHint.module.scss';
import { useKeyboardShapeHintStore } from './keyboardShapeHintStore';
import useCanvasHasDrawing from './useCanvasHasDrawing';

/** Dialog ids of the guided tutorials (app/constants/tutorial-constants.tsx) */
const TUTORIAL_DIALOG_IDS = ['NEW_USER_TUTORIAL', 'INTERFACE_TUTORIAL'];

/**
 * One line of guidance on a fresh, untouched blank drawing. Plain text that every pointer action
 * and file drop passes through; it goes away for good with the document's first edit, import, open
 * or save (freshDocumentStore) and is hidden, not retired, while a tool, drawer, tutorial, preview or
 * 3D canvas is active, while anything is drawn on the canvas that is not committed yet (a dialog's
 * preview, a camera photo) and at phone widths.
 */
const EmptyCanvasHint = (): React.ReactNode => {
  const { beambox: t } = useI18n();
  const isFresh = useFreshDocumentStore((state) => state.isFresh);
  const isMobile = useIsMobile();
  const mode = useCanvasStore((state) => state.mode);
  const mouseMode = useCanvasStore((state) => state.mouseMode);
  const drawerMode = useCanvasStore((state) => state.drawerMode);
  const isInnerEngraving = useInnerEngravingActive();
  const showRulers = useGlobalPreferenceStore((state) => state.show_rulers);
  const { dialogComponents } = use(DialogContext);
  const isTutorialRunning = dialogComponents.some(({ id }) => TUTORIAL_DIALOG_IDS.includes(id));
  // the keyboard shape hint takes this spot while the canvas has keyboard focus (72-9); hidden, not retired
  const isKeyboardHintShown = useKeyboardShapeHintStore((state) => state.isShown);
  // PreviewFloatingBar stays up with the select cursor while the camera is connected or starting
  const isPreviewing = useCameraPreviewStore((state) => state.isPreviewMode || state.isStarting);

  const isOtherwiseShown =
    isFresh &&
    !isMobile &&
    !isInnerEngraving &&
    mode === CanvasMode.Draw &&
    mouseMode === 'select' &&
    drawerMode === 'none' &&
    !isTutorialRunning &&
    !isKeyboardHintShown &&
    !isPreviewing;
  // a fresh document can still have something drawn over it: the material test generator previews
  // its table in the document before it is committed, and Cancel takes it away again
  const hasDrawing = useCanvasHasDrawing(isOtherwiseShown);

  if (!isOtherwiseShown || hasDrawing) return null;

  return (
    <div className={classNames(styles.hint, { [styles['with-rulers']]: showRulers })}>
      {sprintf(t.empty_canvas.hint, { elements: t.left_panel.label.elements, image: t.left_panel.label.photo })}
    </div>
  );
};

export default EmptyCanvasHint;
