import React, { useState } from 'react';

import classNames from 'classnames';

import styles from './MaterialThumbnail.module.scss';
import type { MaterialFamily } from './materialThumbnails';
import { getMaterialFamily, getMaterialPhotoSrc } from './materialThumbnails';

/**
 * material: the material's swatch photo, or its family's tinted tile;
 * custom: a preset the user saved (My presets); manual: a layer edited by hand or a mixed selection;
 * preset: a preset with no material to show
 */
export type ThumbnailKind = 'custom' | 'manual' | 'material' | 'preset';

type Glyph = 'custom' | 'manual' | 'preset' | Exclude<MaterialFamily, 'copper' | 'gold'>;

// 16 × 16 line drawings in the stroke of the tile's ink colour; kept simple enough to read at 12 px
const glyphs: Record<Glyph, React.ReactNode> = {
  acrylic: (
    <>
      <rect height="9" rx="1.5" width="11" x="2.5" y="3.5" />
      <path d="M5.5 10.5 9 6.5M8.5 10.5l2-2.25" />
    </>
  ),
  custom: <path d="M4.5 2.5h7v11L8 11l-3.5 2.5z" />,
  glass: <path d="M5 2.5h6l-.4 3.6a2.6 2.6 0 0 1-5.2 0zM8 8.75v4.75M5.75 13.5h4.5" />,
  leather: (
    <>
      <rect height="11" rx="3" width="11" x="2.5" y="2.5" />
      <rect height="6.5" rx="1.25" strokeDasharray="1.5 1.25" width="6.5" x="4.75" y="4.75" />
    </>
  ),
  manual: (
    <>
      <path d="M2.5 5h11M2.5 11h11" />
      <circle cx="6" cy="5" fill="currentColor" r="1.75" stroke="none" />
      <circle cx="10" cy="11" fill="currentColor" r="1.75" stroke="none" />
    </>
  ),
  metal: (
    <>
      <path d="M8 2.25l4.98 2.875v5.75L8 13.75l-4.98-2.875v-5.75z" />
      <circle cx="8" cy="8" r="2.25" />
    </>
  ),
  paper: <path d="M4 2.5h5l3 3v8H4zM9 2.5v3h3" />,
  plastic: <path d="M8 2.25l5.25 2.9v5.7L8 13.75l-5.25-2.9v-5.7zM2.75 5.15 8 8.05l5.25-2.9M8 8.05v5.7" />,
  preset: <path d="M8 3l5.5 3L8 9 2.5 6zM2.5 9.5l5.5 3 5.5-3" />,
  stone: (
    <path d="M2.75 10.25C2.75 7 5.25 4.5 8.5 4.5c2.75 0 4.75 1.75 4.75 4.25 0 2.75-2.25 4.25-5.25 4.25s-5.25-.5-5.25-2.75z" />
  ),
  textile: <path d="M2 4.5q1.5-1.5 3 0t3 0 3 0 3 0M2 8q1.5-1.5 3 0t3 0 3 0 3 0M2 11.5q1.5-1.5 3 0t3 0 3 0 3 0" />,
  wood: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <circle cx="8" cy="8" r="3" />
      <circle cx="8" cy="8" fill="currentColor" r="0.75" stroke="none" />
    </>
  ),
};

const getGlyph = (kind: ThumbnailKind, family: MaterialFamily | null): Glyph => {
  if (kind !== 'material') return kind;

  if (!family) return 'preset';

  return family === 'copper' || family === 'gold' ? 'metal' : family;
};

export interface MaterialThumbnailProps {
  className?: string;
  kind?: ThumbnailKind;
  /** a presetNames.ts material key */
  material?: string;
  /** edge length in px */
  size?: 16 | 24 | 32 | 48;
}

/**
 * A small square picture of a material, beside its name: the swatch photo when there is one,
 * otherwise a soft tile tinted by the material's family with a line glyph. Decorative only: the
 * name next to it says what it is.
 */
const MaterialThumbnail = ({
  className,
  kind = 'material',
  material,
  size = 32,
}: MaterialThumbnailProps): React.JSX.Element => {
  const src = kind === 'material' ? getMaterialPhotoSrc(material) : null;
  // a photo that cannot load falls back to the tile instead of a broken image
  const [failedSrc, setFailedSrc] = useState<null | string>(null);
  const family = kind === 'material' ? getMaterialFamily(material) : null;
  const tone = kind === 'custom' ? 'custom' : (family ?? 'neutral');
  const showPhoto = src && src !== failedSrc;

  return (
    <span aria-hidden className={classNames(styles.tile, styles[`size-${size}`], className)} data-tone={tone}>
      {showPhoto ? (
        <img alt="" decoding="async" draggable={false} loading="lazy" onError={() => setFailedSrc(src)} src={src} />
      ) : (
        <svg
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.25"
          viewBox="0 0 16 16"
        >
          {glyphs[getGlyph(kind, family)]}
        </svg>
      )}
    </span>
  );
};

export default MaterialThumbnail;
