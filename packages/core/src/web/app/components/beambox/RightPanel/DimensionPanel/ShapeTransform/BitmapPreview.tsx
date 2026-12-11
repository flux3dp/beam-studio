import React from 'react';

import type { BitmapInput, BitmapResult } from '@core/app/svgedit/warp/bitmap';
import { normalize } from '@core/app/svgedit/warp/utils/field';
import type { Box, Field } from '@core/app/svgedit/warp/utils/field';

import styles from './ShapeTransform.module.scss';

interface BitmapPreviewProps {
  image: BitmapInput;
  result?: BitmapResult;
  box: Box;
  field?: Field;
  original: boolean;
}

export default function BitmapPreview({image,result,box,field,original}: BitmapPreviewProps) {
  const [a,b,c] = image.corners;

  if (original) {
    const m = [(b.x-a.x)/image.width,(b.y-a.y)/image.width,(c.x-a.x)/image.height,(c.y-a.y)/image.height,a.x,a.y];
    return <image width={image.width} height={image.height} transform={'matrix('+m.join(' ')+')'} href={image.display} preserveAspectRatio={image.aspect} />;
  }
  if (result) return <image {...result.box} href={result.display} preserveAspectRatio="none" />;
  if (!field) return null;

  const corners = [a,b,{x:b.x+c.x-a.x,y:b.y+c.y-a.y},c].map(p=>normalize(p,box));
  const outline = corners.flatMap((from,edge)=>{
    const to = corners[(edge+1)%4];
    return Array.from({length:24},(_,i)=>{
      const t = i/24;
      const p = field.map(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t);
      return p.x+','+p.y;
    });
  });

  return <polygon className={styles.edge} points={outline.join(' ')} />;
}
