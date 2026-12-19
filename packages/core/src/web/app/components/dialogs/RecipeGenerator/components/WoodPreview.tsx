import React, { useId } from 'react';

import { SCENE_PER_MM } from '../constants';
import type { RecipeBuild } from '../types';

import styles from './Preview.module.scss';

/** In these two recipes the last contour is the perimeter. Even-odd fill leaves mounting holes open. */
export default function WoodPreview({ build }: { build: RecipeBuild }) {
  const id = useId();
  const outline = build.cut.join(' ');
  const width = build.widthMm * SCENE_PER_MM;
  const height = build.heightMm * SCENE_PER_MM;
  const edge = Math.min(12, height * 0.04);

  return (
    <g>
      <defs>
        <pattern height={height} id={`${id}-grain`} patternUnits="userSpaceOnUse" width={width}>
          <rect fill="#edbe81" height={height} width={width} />
          <image
            height={height}
            href="core-img/material-catalog/wood_plywood.jpg"
            opacity="0.42"
            preserveAspectRatio="xMidYMid slice"
            width={width}
          />
        </pattern>
        <linearGradient id={`${id}-light`} x1="0" x2="0.8" y1="0" y2="1">
          <stop stopColor="#fff1ce" stopOpacity="0.5" />
          <stop offset="1" stopColor="#d49039" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <path
        className={styles.sample}
        d={outline}
        fill="#74431f"
        fillRule="evenodd"
        transform={`translate(0 ${edge})`}
      />
      <path d={outline} fill={`url(#${id}-grain)`} fillRule="evenodd" />
      <path
        d={outline}
        fill={`url(#${id}-light)`}
        fillRule="evenodd"
        stroke="#8d512a"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
      {build.engrave.map((d, index) => (
        <path d={d} fill="#512e17" fillOpacity="0.9" key={index} />
      ))}
    </g>
  );
}
