import dayjs from 'dayjs';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { createAiImageTask, pollTaskUntilComplete } from '@core/helpers/api/ai-image';
import type { Style } from '@core/helpers/api/ai-image-config';
import { getInfo } from '@core/helpers/api/flux-id';
import i18n from '@core/helpers/i18n';
import type { IUser } from '@core/interfaces/IUser';

import { AI_COST_PER_IMAGE, LASER_FRIENDLY_VALUE } from '../constants';
import { useAiGenerateStore } from '../useAiGenerateStore';

import { objectToSnakeCase } from './caseConversion';
import { acceptsReferenceImages, getInputFieldsForStyle } from './inputFields';
import { notifyGenerationReady } from './notifyGenerationReady';

export interface ImageGenerationParams {
  style: string;
  styles?: Style[];
  user: IUser | null;
}

/**
 * Reference images the request uses. A style without reference images keeps them in the store (they show
 * again after switching back) but they are neither validated nor sent, which would switch to edit mode.
 */
const getUsedImageInputs = (style: string, styles?: Style[]) =>
  acceptsReferenceImages(style, styles) ? useAiGenerateStore.getState().imageInputs : [];

const validateRequest = ({ style, styles }: ImageGenerationParams): null | string => {
  const t = i18n.lang.beambox.ai_generate;
  const { inputFields } = useAiGenerateStore.getState();
  const imageInputs = getUsedImageInputs(style, styles);

  // 1. Validate Image Count
  if (imageInputs.length > 10) return sprintf(t.validation.max_images, 10);

  // 2. Validate Required Fields
  const fieldDefs = getInputFieldsForStyle(style, styles);

  // Fallback: simple description check if no fields defined
  if (fieldDefs.length === 0) {
    const description = inputFields.description || '';

    if (!description.trim() && imageInputs.length === 0) {
      return t.validation.description_or_image_required;
    }
  }

  // Check defined fields
  for (const field of fieldDefs) {
    const value = inputFields[field.key] || '';

    if (field.required && !value.trim()) {
      return sprintf(t.validation.field_required, field.label);
    }

    if (field.maxLength && value.length > field.maxLength) {
      return sprintf(t.validation.field_exceeds_max_length, field.label, String(field.maxLength));
    }
  }

  return null; // No errors
};

export const handleImageGeneration = async ({ style = 'customize', styles, user }: ImageGenerationParams) => {
  const {
    clearGenerationResults,
    dimensions,
    inputFields,
    isLaserFriendly,
    loadHistory,
    maxImages,
    setState,
    updateHistoryItem,
  } = useAiGenerateStore.getState();

  // The footer asks to sign in while signed out; this covers a session that expired meanwhile.
  // Silent: no account dialog afterwards, and no generation until Generate is pressed again.
  if (!user) {
    dialogCaller.showLoginDialog(undefined, true);

    return;
  }

  // Validation
  const validationError = validateRequest({ style, styles, user });

  if (validationError) {
    setState({ errorMessage: validationError });

    return;
  }

  // Credit Check
  if (!user || user.info.credit < maxImages * AI_COST_PER_IMAGE) {
    alertCaller.popUpCreditAlert({
      available: user?.info.credit || 0,
      required: String(AI_COST_PER_IMAGE * maxImages),
    });

    return;
  }

  // Preparation
  clearGenerationResults();
  setState({ generationStatus: 'generating' });

  const inputs = objectToSnakeCase(inputFields) as Record<string, string>;

  // Laser friendly is sent as the prompt's colour. It is added here instead of being kept in
  // inputFields, which a style change filters down to the fields of the new style.
  if (isLaserFriendly) inputs['color'] = LASER_FRIENDLY_VALUE;

  // Add image counts to inputs due to new api provider doesn't strictly follow max_images param as returned image count
  inputs['image_counts'] = String(maxImages);

  const imageInputs = getUsedImageInputs(style, styles);
  const params = {
    aspect_ratio: dimensions.aspectRatio,
    image_inputs: imageInputs.map((input) => (input.type === 'file' ? input.file : input.url)),
    max_images: maxImages,
    prompt_data: { inputs, style },
    size: dimensions.size,
  };

  // Execution
  const createResponse = await createAiImageTask(params);

  await loadHistory();

  // Error Handling
  if ('error' in createResponse) {
    setState({ errorMessage: createResponse.error, generationStatus: 'failed' });

    return;
  }

  // Polling
  const { uuid } = createResponse;

  setState({ generationUuid: uuid });

  const result = await pollTaskUntilComplete(uuid, (state) => updateHistoryItem(uuid, { state }));

  // Completion Phase
  if (result.success && result.imageUrls) {
    // Update credits info first, then update store state to trigger re-render
    await getInfo({ silent: true });
    setState({ generatedImages: result.imageUrls, generationStatus: 'success' });
    updateHistoryItem(uuid, { completed_at: dayjs().toISOString(), result_urls: result.imageUrls, state: 'success' });

    // Closed AI Create while waiting: say the results are ready, with a way back to them
    if (result.imageUrls.length > 0 && useCanvasStore.getState().drawerMode !== 'ai-generate') {
      notifyGenerationReady(uuid);
    }
  } else {
    const failMsg = result.error || i18n.lang.beambox.ai_generate.error.generation_failed;

    setState({ errorMessage: failMsg, generationStatus: 'failed' });
    updateHistoryItem(uuid, { fail_msg: failMsg, state: 'fail' });
  }
};
