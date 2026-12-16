import { memo, useId, useMemo } from 'react';

import { svgPath } from '../geometry';
import type { Bounds, Geometry, Hole, Point, Polygon, Side } from '../types';

import { colors, drillColor } from './colors';
import styles from './Viewport.module.scss';

interface BoardProps {
  geometry: Geometry;
  holes: Hole[];
  mode: 'copper' | 'keep' | 'removal';
  overlay?: Geometry;
  routes?: string[];
  scale: number;
  side: Side;
  zones: Polygon[];
}

function slotPath({ diameter, end, x, y }: Hole): string {
  if (!end) return '';

  const angle = Math.atan2(end.y - y, end.x - x);
  const r = diameter / 2;
  const dx = r * Math.sin(angle);
  const dy = -r * Math.cos(angle);
  const cap = 'A' + r + ',' + r + ' 0 0 1 ';

  return [
    'M',
    x + dx,
    y + dy,
    'L',
    end.x + dx,
    end.y + dy,
    cap,
    end.x - dx,
    end.y - dy,
    'L',
    x - dx,
    y - dy,
    cap,
    x + dx,
    y + dy,
    'Z',
  ].join(' ');
}

const Drills = memo(({ holes, routes }: { holes: Hole[]; routes?: string[] }) => (
  <g fill="#11151a" stroke={colors.hole}>
    {holes.map(({ diameter, end, intent, tool, x, y }, i) => (
      <g
        key={i}
        stroke={drillColor(routes?.[i])}
        strokeDasharray={routes?.[i] === 'exclude' ? '2 2' : undefined}
        strokeWidth={routes ? 1.6 : 1}
      >
        <title>{`${routes?.[i] ?? ''} ${tool} · ${intent} · Ø${diameter} mm`}</title>
        {end ? (
          <path d={slotPath(holes[i])} vectorEffect="non-scaling-stroke" />
        ) : (
          <circle cx={x} cy={y} r={diameter / 2} vectorEffect="non-scaling-stroke" />
        )}
      </g>
    ))}
  </g>
));

export const Board = memo(({ geometry, holes, mode, overlay, routes, scale, side, zones }: BoardProps) => {
  const id = useId();
  const board = useMemo(() => svgPath(geometry.board), [geometry.board]);
  const material = useMemo(() => svgPath(geometry[mode]), [geometry, mode]);
  const target = useMemo(() => svgPath(geometry.target ?? geometry.copper), [geometry]);
  const other = useMemo(() => overlay && svgPath(overlay.copper), [overlay]);
  const spacing = 9 / scale;

  return (
    <g fillRule="evenodd">
      <defs>
        <pattern height={spacing} id={id} patternTransform="rotate(45)" patternUnits="userSpaceOnUse" width={spacing}>
          <rect fill="#426927" fillOpacity={0.7} height={spacing} width={spacing} />
          <rect fill={colors.protected} height={spacing} width={spacing / 5} />
        </pattern>
        <clipPath id={`${id}-keep`}>
          <path clipRule="evenodd" d={material} />
        </clipPath>
      </defs>
      <path d={board} fill={colors.board} />
      {mode === 'keep' ? (
        <>
          <path d={material} fill={colors.foil[side]} />
          <path clipPath={`url(#${id}-keep)`} d={target} fill={colors[side]} />
        </>
      ) : (
        <path d={material} fill={mode === 'removal' ? colors.removal : colors[side]} />
      )}
      {other && <path d={other} fill={side === 'top' ? colors.bottom : colors.top} opacity={0.55} />}
      {mode !== 'copper' &&
        zones.map((zone, index) => (
          <path
            d={svgPath([zone])}
            fill={`url(#${id})`}
            key={index}
            stroke={colors.protected}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      <path d={board} fill="none" stroke="#b1bdca" vectorEffect="non-scaling-stroke" />
      <Drills holes={holes} routes={routes} />
    </g>
  );
});

export const Grid = ({ origin, scale }: { origin: Point; scale: number }) => {
  const id = useId();
  // Anchor the dots to the board and choose a 1, 2 or 5 × 10ⁿ mm pitch as the user zooms.
  const minimum = 16 / scale;
  const base = 10 ** Math.floor(Math.log10(minimum));
  const pitch = scale * base * (minimum <= base * 2 ? 2 : minimum <= base * 5 ? 5 : 10);

  return (
    <>
      <defs>
        <pattern
          height={pitch}
          id={id}
          patternUnits="userSpaceOnUse"
          width={pitch}
          x={origin.x - pitch / 2}
          y={origin.y - pitch / 2}
        >
          <circle cx={pitch / 2} cy={pitch / 2} fill="#434b57" r={0.9} />
        </pattern>
      </defs>
      <rect fill={`url(#${id})`} height="100%" width="100%" />
    </>
  );
};

interface DimensionsProps {
  bounds: Bounds;
  cx: number;
  cy: number;
  output?: boolean;
  scale: number;
}

export const Dimensions = ({ bounds, cx, cy, output, scale }: DimensionsProps) => {
  const width = bounds.width * scale;
  const height = bounds.height * scale;
  const ruler = (value: number) => {
    const half = (value * scale) / 2;
    const label = value.toFixed(2) + ' mm';
    const gap = label.length * 4 + 8;
    const inline = half > gap + 12;
    const line = inline ? `M${-half},0H${-gap}M${gap},0H${half}` : `M${-half},0H${half}`;

    return (
      <>
        <path d={`${line}M${-half},-8v24M${half},-8v24`} shapeRendering="crispEdges" stroke="#707b8a" />
        <text y={inline ? 4 : -12}>{label}</text>
      </>
    );
  };

  return (
    <g className={styles.dimensions} textAnchor="middle" transform={`translate(${cx} ${cy})`}>
      {output && (
        <rect
          fill="none"
          height={height}
          stroke="#707b8a"
          strokeDasharray="4 4"
          width={width}
          x={-width / 2}
          y={-height / 2}
        />
      )}
      <g transform={`translate(0 ${-height / 2 - 24})`}>{ruler(bounds.width)}</g>
      <g transform={`translate(${width / 2 + 24} 0) rotate(90)`}>{ruler(bounds.height)}</g>
    </g>
  );
};
