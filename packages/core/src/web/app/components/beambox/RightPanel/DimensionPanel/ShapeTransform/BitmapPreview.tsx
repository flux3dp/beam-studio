import React from 'react';

import type { BitmapInput, BitmapResult } from '@core/app/svgedit/warp/bitmap';
import { normalize } from '@core/app/svgedit/warp/utils/field';
import type { Box, Field } from '@core/app/svgedit/warp/utils/field';

import styles from './ShapeTransform.module.scss';

interface BitmapPreviewProps {
  box: Box;
  field?: Field;
  image: BitmapInput;
  original: boolean;
  result?: BitmapResult;
}

export default function BitmapPreview({ box, field, image, original, result }: BitmapPreviewProps) {
  const [a, b, c] = image.corners;

  if (original) {
    const m = [
      (b.x - a.x) / image.width,
      (b.y - a.y) / image.width,
      (c.x - a.x) / image.height,
      (c.y - a.y) / image.height,
      a.x,
      a.y,
    ];

    return (
      <image
        filter={image.filter}
        height={image.height}
        href={image.display}
        preserveAspectRatio={image.aspect}
        transform={'matrix(' + m.join(' ') + ')'}
        width={image.width}
      />
    );
  }

  if (result) return <image {...result.box} filter={image.filter} href={result.display} preserveAspectRatio="none" />;

  if (!field) return null;

  const corners = [a, b, { x: b.x + c.x - a.x, y: b.y + c.y - a.y }, c].map((p) => normalize(p, box));
  const outline = corners.flatMap((from, edge) => {
    const to = corners[(edge + 1) % 4];

    return Array.from({ length: 24 }, (_, i) => {
      const t = i / 24;
      const p = field.map(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);

      return p.x + ',' + p.y;
    });
  });

  return <polygon className={styles.edge} points={outline.join(' ')} />;
}
