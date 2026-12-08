import React from 'react';

import {
  getTagCorners,
  getTagOuterCorners,
  TAG_CELLS,
  TAG_PATHS,
  TAG_SIZE_MM,
} from '@core/helpers/device/promark/calibration-tags';

import styles from './Calibration.module.scss';

interface PromarkTagFigureProps {
  /** as an indicator beside the manual photo: tags in grey, larger numbers, a click picks the point */
  onSelect?: (index: number) => void;
  /** the point being dragged, in red; all points are red without it */
  selectedIndex?: number;
  /** field width in mm, as in `TAG_LAYOUT` */
  width: number;
}

const RED = '#e53935';
const GREY = '#8c8c8c';

/**
 * The tag sheet of the field as engraved, with the numbered points the manual steps drag onto the outer corners.
 * Drawn from the same constants as the engraving, so it follows the lens and the ids; stands in for an animation.
 */
const PromarkTagFigure = ({ onSelect, selectedIndex, width }: PromarkTagFigureProps): React.JSX.Element => {
  const isIndicator = Boolean(onSelect);
  const pad = width * 0.1;
  // small beside the photo: the numbers carry the meaning there, the tags only the place
  const ring = width * (isIndicator ? 0.055 : 0.035);
  const svg = (
    <svg
      className={isIndicator ? undefined : styles.tagFigure}
      height={isIndicator ? '100%' : undefined}
      role="img"
      viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${width + 2 * pad}`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect fill="#d9d9d9" height={width + 2 * pad} rx={pad / 3} width={width + 2 * pad} x={-pad} y={-pad} />
      <rect fill="#111" height={width} width={width} />
      {getTagCorners(width).map(({ corners: [[x, y]], id }) => (
        <path
          d={TAG_PATHS[id]}
          fill={isIndicator ? '#bfbfbf' : '#fff'}
          key={id}
          transform={`translate(${x} ${y}) scale(${TAG_SIZE_MM / TAG_CELLS})`}
        />
      ))}
      {getTagOuterCorners(width).map(([x, y], i) => {
        const color = selectedIndex === undefined || selectedIndex === i ? RED : GREY;

        return (
          <g
            cursor={onSelect ? 'pointer' : undefined}
            fill="none"
            key={i}
            onClick={onSelect ? () => onSelect(i) : undefined}
            stroke={color}
            strokeWidth={ring / 4}
          >
            <circle cx={x} cy={y} r={ring} />
            <circle cx={x} cy={y} fill={color} r={ring / 4} stroke="none" />
            {/* above the top points, below the bottom ones: never over a tag */}
            <text
              fill={color}
              fontFamily="sans-serif"
              fontSize={ring * 1.8}
              stroke="none"
              textAnchor="middle"
              x={x}
              y={i < 2 ? y - ring * 1.6 : y + ring * 2.9}
            >
              {i}
            </text>
          </g>
        );
      })}
    </svg>
  );

  return isIndicator ? <div className={styles.tagIndicator}>{svg}</div> : svg;
};

export default PromarkTagFigure;
