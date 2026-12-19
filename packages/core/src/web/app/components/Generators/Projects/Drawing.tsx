import React, { useId } from 'react';

import type { Plan } from './types';

interface DrawingProps {
  label?: string;
  paths?: boolean;
  photo?: { height: number; inset: number; url: string; width: number };
  plan: Plan;
  sweepMm?: number;
}

/** The inner contours of each plate punch out holes in the face and its edge alike. */
export default function Drawing({ label, paths, photo, plan, sweepMm }: DrawingProps) {
  const id = useId().replace(/:/g, '');
  const width = plan.widthMm * 10;
  const height = plan.heightMm * 10;
  const pad = Math.max(width, height) * 0.05;
  const cut = plan.cut.join(' ');

  return (
    <svg
      aria-hidden={!label}
      aria-label={label}
      height="100%"
      role={label ? 'img' : undefined}
      viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`}
      width="100%"
    >
      {!paths && (
        <>
          <defs>
            <linearGradient id={id} x1="0" x2="0.4" y1="0" y2="1">
              <stop stopColor="#ffdfa8" />
              <stop offset=".5" stopColor="#f4c687" />
              <stop offset="1" stopColor="#e6ae70" />
            </linearGradient>
          </defs>
          {photo && (
            <image
              height={photo.height * 10}
              href={photo.url}
              preserveAspectRatio="xMidYMid slice"
              width={photo.width * 10}
              x={photo.inset * 10}
              y={photo.inset * 10}
            />
          )}
          <path d={cut} fill="#95552f" fillRule="evenodd" transform={`translate(0 ${pad * 0.22})`} />
        </>
      )}
      <path
        d={cut}
        data-operation="cut"
        fill={paths ? 'none' : `url(#${id})`}
        fillRule="evenodd"
        stroke={paths ? '#df4343' : '#b4713c'}
        strokeWidth={paths ? 1.4 : 0.65}
        vectorEffect="non-scaling-stroke"
      />
      {plan.engrave.map((d, i) => (
        <path d={d} data-operation="engrave" fill={paths ? '#222' : '#633717'} key={i} />
      ))}
      {plan.score && (
        <path
          d={plan.score.paths.join(' ')}
          data-operation="score"
          fill="none"
          stroke="#1677ff"
          strokeDasharray={plan.score.dash?.join(' ')}
          strokeWidth={Math.max(1, Math.max(width, height) / 320)}
        />
      )}
      {!paths && sweepMm !== undefined && (
        <g data-clock-sweep="" fill="none" stroke="#176fad" transform={`translate(${width / 2} ${height / 2})`}>
          <circle r={sweepMm * 10} strokeDasharray="18 10" strokeWidth={3} />
          <path d={`M0 0V-${sweepMm * 10}`} strokeLinecap="round" strokeWidth={8} transform="rotate(56)" />
          <circle fill="#176fad" r={12} />
        </g>
      )}
    </svg>
  );
}
