import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
import NS from '@core/app/constants/namespaces';
import type { ArtworkBounds } from '@core/helpers/myAssets/types';
import type { ILang } from '@core/interfaces/ILang';

/**
 * The preview of saved artwork, drawn from the stored representation itself as an image (no
 * script runs in an image, and no separate thumbnail is stored). A line with no height or width
 * still gets a visible box.
 */
export const getArtworkPreviewUrl = (markup: string, { height, width, x, y }: ArtworkBounds): string => {
  const pad = Math.max(width, height) * 0.05 || 1;
  const viewBox = [x - pad, y - pad, width + pad * 2, height + pad * 2].join(' ');
  const svg = `<svg xmlns="${NS.SVG}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet">${markup}</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const toMm = (sceneUnits: number): string => {
  const mm = sceneUnits / constant.dpmm;

  // Keep sub-tenth differences visible at the work area limit.
  return String(Math.round(mm * 1000) / 1000);
};

/** "35 × 18 mm": the physical size the artwork keeps on every insert */
export const formatArtworkSize = ({ height, width }: ArtworkBounds, lang: ILang['my_assets']): string =>
  sprintf(lang.size, { height: toMm(height), width: toMm(width) });
