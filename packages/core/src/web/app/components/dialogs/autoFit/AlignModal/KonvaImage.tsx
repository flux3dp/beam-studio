import type { ReactNode } from 'react';
import React, { useEffect, useRef } from 'react';

import type Konva from 'konva';
import { Image, Transformer } from 'react-konva';

import type { ImageDimension } from './dimension';

interface Props {
  image: HTMLCanvasElement;
  initDimension: ImageDimension;
  isDragging: boolean;
  onChange: (imageDimension: Partial<ImageDimension>) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  ref: React.RefObject<Konva.Image | null>;
}

const KonvaImage = ({
  image,
  initDimension,
  isDragging,
  onChange,
  onMouseEnter,
  onMouseLeave,
  ref: imageRef,
}: Props): ReactNode => {
  const transformerRef = useRef<Konva.Transformer>(null);

  useEffect(() => {
    if (imageRef.current) transformerRef.current?.nodes([imageRef.current]);
  }, [image, imageRef]);

  const { height, rotation, width, x, y } = initDimension;

  return (
    <>
      <Image
        cursor="move"
        draggable={!isDragging}
        height={height}
        image={image}
        onDragEnd={(e) => {
          onChange({ x: e.target.x(), y: e.target.y() });
        }}
        onDragMove={(e) => {
          onChange({ x: e.target.x(), y: e.target.y() });
        }}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onTransform={() => {
          const node = imageRef.current!;
          const scaleX = node.scaleX();
          const scaleY = node.scaleY();

          onChange({
            height: node.height() * scaleY,
            rotation: node.rotation(),
            width: node.width() * scaleX,
            x: node.x(),
            y: node.y(),
          });
        }}
        onTransformEnd={() => {
          const node = imageRef.current!;
          const scaleX = node.scaleX();
          const scaleY = node.scaleY();

          node.scaleX(1);
          node.scaleY(1);
          node.width(node.width() * scaleX);
          node.height(node.height() * scaleY);
          onChange({
            height: node.height(),
            rotation: node.rotation(),
            width: node.width(),
            x: node.x(),
            y: node.y(),
          });
        }}
        ref={imageRef}
        rotation={rotation}
        width={width}
        x={x}
        y={y}
      />
      <Transformer
        anchorSize={8}
        anchorStyleFunc={(anchor) => {
          anchor.width(8);
          anchor.height(8);
          anchor.strokeWidth(2);
          anchor.cornerRadius(4);

          if (anchor.hasName('rotater')) {
            anchor.fill('#12b700');
            anchor.stroke('#0000ff');
          } else {
            anchor.stroke('#000000');
          }
        }}
        borderDash={[5, 5]}
        borderStroke="#0000ff"
        flipEnabled={false}
        ref={transformerRef}
        rotateAnchorCursor="url(core-img/rotate.png) 12 12, auto"
        rotateAnchorOffset={20}
      />
    </>
  );
};

export default KonvaImage;
