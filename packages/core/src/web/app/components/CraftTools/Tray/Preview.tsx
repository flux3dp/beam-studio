import React, { useRef, useState } from 'react';

import { dimensions, layout, mm, slots } from './geometry';
import type { Tray } from './geometry';
import styles from './Tray.module.scss';

interface PreviewProps {
  labels: string[];
  tray: Tray;
}

interface AssemblyProps extends PreviewProps {
  description: string;
  spread: boolean;
}

export function Assembly({ description, labels, spread, tray }: AssemblyProps) {
  const [angle, setAngle] = useState(32);
  const drag = useRef<null | number>(null);
  const { depth, front, height, length, rimX, rimY, side, thickness: t, width } = tray;
  const { frontWidth, sideWidth } = dimensions(tray);
  const gap = spread ? Math.min(width, depth) * 0.24 : 0;
  const s = Math.sin((angle * Math.PI) / 180);
  const c = Math.cos((angle * Math.PI) / 180);
  const xs: number[] = [];
  const ys: number[] = [];
  const project = (x: number, y: number, z: number) => {
    const u = c * x - s * y;
    const v = 0.53 * (s * x + c * y) - 0.848 * z;

    xs.push(u);
    ys.push(v);

    return `${u},${v}`;
  };
  const faces: React.ReactNode[] = [];
  const block = (id: number, x: number, y: number, z: number, w: number, d: number, h: number) => {
    const nx = s > 0 ? x + w : x;
    const ny = c > 0 ? y + d : y;
    const top = z + h;
    const color = id === 1 ? '#9ecafa' : '#edc38b';
    const edge = id === 1 ? '#618cb8' : '#af7745';
    const face = (fill: string, ...vertices: string[]) => {
      faces.push(
        <polygon fill={fill} key={faces.length} points={vertices.join(' ')} stroke={id === 1 ? '#2b6cb8' : '#855331'}>
          <title>{labels[id]}</title>
        </polygon>,
      );
    };

    face(w > d ? edge : color, project(nx, y, z), project(nx, y + d, z), project(nx, y + d, top), project(nx, y, top));
    face(d > w ? edge : color, project(x, ny, z), project(x + w, ny, z), project(x + w, ny, top), project(x, ny, top));
    face(
      id === 1 ? '#d8ebff' : '#fee0b6',
      project(x, y, top),
      project(x + w, y, top),
      project(x + w, y + d, top),
      project(x, y + d, top),
    );
  };

  block(0, 0, 0, 0, width, depth, t);
  slots(tray).forEach((hole, i) => {
    faces.push(<polygon fill="#744321" key={`slot-${i}`} points={hole.map(([x, y]) => project(x, y, t)).join(' ')} />);
  });

  // Draw far walls before near walls as the viewer rotates around the tray.
  const drawFront = (near: boolean) => {
    const atFront = near === c > 0;
    const y = atFront ? depth - rimY - t + gap : rimY - gap;
    const id = atFront ? 1 : 2;

    if (spread) front.forEach((p) => block(id, rimX + p * frontWidth - length / 2, y, gap, length, t, t));

    block(id, rimX, y, t + gap, frontWidth, t, height - t);
  };
  const drawSide = (near: boolean) => {
    const atRight = near === s > 0;
    const x = atRight ? width - rimX - t + gap : rimX - gap;
    const id = atRight ? 4 : 3;

    if (spread) side.forEach((p) => block(id, x, rimY + t + p * sideWidth - length / 2, gap, t, length, t));

    block(id, x, rimY + t, t + gap, t, sideWidth, height - t);
  };

  drawFront(false);
  drawSide(false);
  drawSide(true);
  drawFront(true);

  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const pad = Math.max(width, depth, height) * 0.09;

  return (
    <svg
      aria-label={description}
      className={styles.rotate}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault();
          setAngle(angle + (event.key === 'ArrowLeft' ? -10 : 10));
        }
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = event.clientX - angle;
      }}
      onPointerMove={(event) => {
        if (drag.current !== null) setAngle(event.clientX - drag.current);
      }}
      role="img"
      strokeLinejoin="round"
      strokeWidth={pad * 0.034}
      tabIndex={0}
      viewBox={`${left - pad} ${top - pad} ${Math.max(...xs) - left + 2 * pad} ${Math.max(...ys) - top + 2 * pad}`}
    >
      {faces}
    </svg>
  );
}

interface SheetProps extends PreviewProps {
  original?: Tray;
}

export function Sheet({ labels, original, tray }: SheetProps) {
  const { height, panels, width } = layout(tray);
  const old = original && layout(original);
  const w = Math.max(width, old?.width ?? 0);
  const h = Math.max(height, old?.height ?? 0);
  const pad = Math.max(w, h) * 0.04;

  return (
    <svg aria-label={labels.join(', ')} role="img" viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`}>
      {panels.map(({ d, h: ph, w: pw, x, y }, i) => {
        const size = Math.min(pad * 0.52, pw / 12, (ph - tray.thickness) / 3.5);
        const label = labels[i];

        return (
          <g key={i}>
            <path
              d={d}
              fill={i === 1 ? '#e4f1ff' : '#fff'}
              fillRule="evenodd"
              stroke="#365570"
              strokeWidth={pad * 0.061}
            />
            <text fill="#254666" fontSize={size} textAnchor="middle" x={x + pw / 2} y={y + ph / 2 - size / 4}>
              {label}
              <tspan dy="1.35em" fontSize={size * 0.88} x={x + pw / 2}>
                {mm(pw)} × {mm(ph)}
              </tspan>
            </text>
          </g>
        );
      })}
      {old?.panels.map(({ d }, i) => (
        <path d={d} fill="none" key={i} stroke="#c77526" strokeDasharray={pad * 0.3} strokeWidth={pad * 0.065} />
      ))}
    </svg>
  );
}
