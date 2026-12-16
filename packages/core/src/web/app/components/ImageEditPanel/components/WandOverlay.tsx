import React, { useMemo } from 'react';

import { Image, Layer } from 'react-konva';

import type { WandPreview } from '../utils/getMagicWandFilter';
import { getWandOverlay } from '../utils/getMagicWandFilter';

export default function WandOverlay({ all, selection }: WandPreview) {
  const overlay = useMemo(() => {
    if (!selection) return null;

    const pixels = getWandOverlay(selection, all);
    const canvas = document.createElement('canvas');

    canvas.width = pixels.width;
    canvas.height = pixels.height;
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);

    return canvas;
  }, [all, selection]);

  if (!overlay) return null;

  return (
    <Layer listening={false} pixelRatio={1}>
      <Image image={overlay} />
    </Layer>
  );
}
