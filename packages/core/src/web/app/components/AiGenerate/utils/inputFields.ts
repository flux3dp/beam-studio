import type { InputField, Style } from '@core/helpers/api/ai-image-config';

import { getStyleConfig } from './categories';

/**
 * Gets input fields for a style from the backend configuration.
 */
export const getInputFieldsForStyle = (styleId: null | string, styles?: Style[]): InputField[] => {
  if (!styleId || !styles) return [];

  const style = styles.find((s) => s.id === styleId);

  return style?.inputFields || [];
};

/**
 * Whether a style takes reference images: it has the edit mode and a description field, the same
 * condition under which the description field shows its upload area (InputFieldsSection).
 */
export const acceptsReferenceImages = (styleId: string, styles: Style[] = []): boolean =>
  !!getStyleConfig(styleId, styles).modes?.includes('edit') &&
  getInputFieldsForStyle(styleId, styles).some((field) => field.key === 'description');
