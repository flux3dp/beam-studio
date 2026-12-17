import type { GlobalPreference } from '@core/interfaces/Preference';

export const MAX_THUMBNAIL_SIZE = 500;

export const fitThumbnailToContent = (
  scope: GlobalPreference['task-thumbnail-scope'],
  currentPosition: boolean,
): boolean => currentPosition || scope !== 'workarea';

/** Coordinates are SVG units for a full job, preview world units for a remaining path. */
export function getThumbnailFrame({ height, width, x, y }: Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>) {
  const longest = Math.max(width, height);

  if (![x, y, width, height].every(Number.isFinite) || longest <= 0 || width < 0 || height < 0) return null;

  // Pad both axes equally, including horizontal and vertical cuts with zero thickness.
  const padding = longest / 16;
  const scale = MAX_THUMBNAIL_SIZE / (longest + 2 * padding);

  return {
    height: height + 2 * padding,
    pixelHeight: Math.round((height + 2 * padding) * scale),
    pixelWidth: Math.round((width + 2 * padding) * scale),
    width: width + 2 * padding,
    x: x - padding,
    y: y - padding,
  };
}
