import React, { useRef } from 'react';

import { MAX_CONE_TILT } from '@core/app/svgedit/rotary/geometry';
import { radians } from '@core/app/svgedit/rotary/ring';
import UnitInput from '@core/app/widgets/UnitInput';

import styles from './index.module.scss';

interface TiltControlProps {
  children: React.ReactNode;
  entry?: 'left' | 'right';
  id: string;
  label: string;
  onChange: (value: number) => void;
  onInvalid: () => void;
  onPreview: (value: null | number) => void;
  value: number;
}

export default function TiltControl({
  children,
  entry,
  id,
  label,
  onChange,
  onInvalid,
  onPreview,
  value,
}: TiltControlProps) {
  const min = entry ? 0 : -MAX_CONE_TILT;
  const max = entry ? 89 : MAX_CONE_TILT;
  const side = entry === 'left' ? -1 : 1;
  const drag = useRef<null | { id: number; value: number; x: number; y: number }>(null);
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n * 10) / 10));
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return;

    const x = side * (event.clientX - drag.current.x);
    const y = drag.current.y - event.clientY;

    if (Math.hypot(x, y) < 5) return;

    const angle = clamp((Math.atan2(y, x) * 180) / Math.PI);

    if (angle === drag.current.value) return;

    drag.current.value = angle;
    onPreview(angle);
  };
  const cancel = () => {
    drag.current = null;
    onPreview(null);
  };
  const point = (a: number) => [26 * Math.cos(radians(a)), -26 * Math.sin(radians(a))].join(' ');
  const arc = (from: number, to: number) => 'M' + point(from) + ' A26 26 0 0 ' + Number(to < from) + ' ' + point(to);

  return (
    <div className={styles.tilt}>
      <div className={styles.tiltLabel}>{children}</div>
      <div
        aria-label={label}
        aria-valuemax={max}
        aria-valuemin={min}
        aria-valuenow={value}
        aria-valuetext={value.toFixed(1) + '°'}
        className={styles.dial}
        id={id + '-dial'}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && drag.current) {
            event.preventDefault();
            event.stopPropagation();
            cancel();

            return;
          }

          const step = event.shiftKey ? 0.1 : 1;
          const keys: Record<string, number> = {
            ArrowDown: -step,
            ArrowLeft: -step,
            ArrowRight: step,
            ArrowUp: step,
            End: max - value,
            Home: min - value,
          };

          if (!Object.hasOwn(keys, event.key)) return;

          event.preventDefault();
          onChange(clamp(value + keys[event.key]));
        }}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;

          const dial = event.currentTarget;

          dial.focus({ preventScroll: true });
          dial.setPointerCapture(event.pointerId);

          // The dial is fixed for this drag. Keep layout reads off pointermove.
          const box = dial.getBoundingClientRect();

          drag.current = { id: event.pointerId, value, x: box.left + box.width / 2, y: box.top + box.height / 2 };

          if (!(event.target instanceof SVGCircleElement && event.target.hasAttribute('data-handle'))) move(event);
        }}
        onPointerMove={move}
        onPointerUp={(event) => {
          if (drag.current?.id !== event.pointerId) return;

          const next = drag.current.value;

          cancel();
          onChange(next);
        }}
        role="slider"
        tabIndex={0}
      >
        <svg aria-hidden fill="none" stroke="currentColor" strokeLinecap="round" viewBox="-36 -36 72 72">
          <g transform={'scale(' + side + ' 1)'}>
            <circle opacity=".24" r="34.5" />
            {Array.from({ length: 24 }, (_, i) => (
              <path
                d={i % 6 ? 'M30 0H32' : 'M28 0H32'}
                key={i}
                opacity={i % 6 ? 0.28 : 0.65}
                transform={'rotate(' + 15 * i + ')'}
              />
            ))}
            <path d="M-26 0H26" opacity=".45" strokeDasharray="2 3" />
            <path d={arc(min, max)} opacity=".24" strokeWidth="3" />
            <g className={styles.arm}>
              <path d={arc(0, value)} strokeWidth="3" />
              <g transform={'rotate(' + -value + ')'}>
                <path d="M-21 0H26" strokeWidth="2" />
                <circle fill="currentColor" r="2.75" />
                <circle cx="26" data-handle fill="currentColor" r="6" stroke="white" strokeWidth="1.75" />
              </g>
            </g>
          </g>
        </svg>
      </div>
      <UnitInput
        data-testid={entry ? 'rotary-tilt' : 'rotary-cone-tilt'}
        displayFractionDigits={1}
        id={id}
        isInch={false}
        max={max}
        min={min}
        onChange={(n) => {
          if (n !== null && Number.isFinite(n)) onChange(n);
        }}
        onOutOfRange={onInvalid}
        outOfRange="reject"
        precision={1}
        step={0.1}
        suffix="°"
        value={value}
      />
    </div>
  );
}
