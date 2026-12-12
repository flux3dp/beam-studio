import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import i18n from '@core/helpers/i18n';

import { useAiGenerateStore } from '../useAiGenerateStore';

import { validateImageFiles } from './fileValidation';

/** Id of the object panel action, to hand focus back to it when AI Create closes */
export const USE_IN_AI_CREATE_ID = 'use-in-ai-create';

const AI_CREATE_ENTRY_ID = 'left-AiGenerate';

let isReading = false;
let unsubscribeFocusReturn: (() => void) | null = null;

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/**
 * Reads the bitmap's source image (not the processed preview), so rotation, scale and threshold do not
 * matter. Nothing leaves the machine.
 */
const readSourceImage = async (elem: Element): Promise<File | null> => {
  const url = originalUrl(elem);

  if (!url) return null;

  try {
    const blob = await (await fetch(url)).blob();
    const extension = EXTENSIONS[blob.type] ?? (blob.type.split('/')[1] || 'img');

    return new File([blob], `canvas-image.${extension}`, { type: blob.type });
  } catch (error) {
    console.error('Failed to read the canvas image', error);

    return null;
  }
};

/** When AI Create closes, return focus to this action, or to the AI Create entry if the action is gone */
const returnFocusOnClose = () => {
  unsubscribeFocusReturn?.();
  unsubscribeFocusReturn = useCanvasStore.subscribe((state, prev) => {
    if (prev.drawerMode !== 'ai-generate' || state.drawerMode === 'ai-generate') return;

    unsubscribeFocusReturn?.();
    unsubscribeFocusReturn = null;
    requestAnimationFrame(() => {
      (document.getElementById(USE_IN_AI_CREATE_ID) ?? document.getElementById(AI_CREATE_ENTRY_ID))?.focus();
    });
  });
};

/**
 * "Use in AI Create": opens the AI Create editor and hands it the selected bitmap as a reference image
 * for the user to review. It never uploads, generates or spends credits; the drawer
 * (usePendingReference) adds the image once the style configuration is known.
 */
export const addCanvasImageAsReference = async (elem: Element): Promise<void> => {
  // one addition per press, however often it is tapped while one is pending
  if (isReading || useAiGenerateStore.getState().pendingReference) return;

  isReading = true;

  try {
    const file = await readSourceImage(elem);
    const t = i18n.lang.beambox.ai_generate.upload;
    const error = file ? validateImageFiles([file], 0, Number.POSITIVE_INFINITY) : t.read_failed;

    useAiGenerateStore.getState().setState({
      pendingReference: error ? null : file,
      referenceNotice: error,
      showHistory: false,
    });
    useCanvasStore.getState().setDrawerMode('ai-generate');
    returnFocusOnClose();
  } finally {
    isReading = false;
  }
};
