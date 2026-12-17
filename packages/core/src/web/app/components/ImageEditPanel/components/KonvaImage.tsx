import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';

import type Konva from 'konva';
import type { Filter } from 'konva/lib/Node';
import { Image } from 'react-konva';

import { pixelMask, type ShapeMask } from '../shapeMask/geometry';

interface Props {
  cornerRadius?: number;
  filters?: Filter[];
  image?: HTMLImageElement;
  shapeMask?: null | ShapeMask;
}

const KonvaImage = ({ cornerRadius = 0, filters, image, ref, shapeMask }: Props & { ref?: React.Ref<Konva.Image> }) => {
  const imageRef = useRef<Konva.Image>(null);
  // Clip while building the image cache. This keeps sampling, the eraser
  // composite and full-resolution output on the same pixels.
  const sceneFunc = useMemo(() => {
    if (!shapeMask || !image) return undefined;

    const path = pixelMask(shapeMask, image.naturalWidth, image.naturalHeight);

    return (context: Konva.Context, shape: Konva.Shape) => {
      context.save();
      context.clip(path, shapeMask.rule);
      (shape as Konva.Image)._sceneFunc(context);
      context.restore();
    };
  }, [image, shapeMask]);

  useImperativeHandle(ref, () => imageRef.current!, []);

  useEffect(() => {
    if (image) {
      imageRef.current!.cache({ pixelRatio: 1 });
    }
  }, [image, cornerRadius, sceneFunc]);

  // The layer holds the manual erase mask. Only the filtered, rounded image
  // supplies colour, and it can never exceed its original opacity.
  return (
    <Image
      cornerRadius={cornerRadius}
      filters={filters}
      globalCompositeOperation="source-out"
      image={image}
      ref={imageRef}
      sceneFunc={sceneFunc}
    />
  );
};

export default KonvaImage;
