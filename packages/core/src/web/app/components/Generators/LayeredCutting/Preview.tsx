import React, { useEffect, useId, useRef, useState } from 'react';

import { Segmented, Spin } from 'antd';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import { ThemeImage } from './ArtworkChoices';
import type { Stack } from './build';
import type { Raster } from './contours';
import type { Labels } from './labels';
import styles from './Layered.module.scss';

function Original({ raster }: { raster: Raster }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { height, pixels, width } = raster;

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');

    if (!ctx) return;

    const image = ctx.createImageData(width, height);

    pixels.forEach((v, i) => image.data.set([v, v, v, 255], 4 * i));
    ctx.putImageData(image, 0, 0);
  }, [height, width, pixels]);

  return <canvas height={height} ref={ref} width={width} />;
}

interface PreviewProps {
  build?: Stack;
  caption: string;
  error?: string;
  loading: boolean;
  raster?: Raster;
  requested: number;
  t: Labels;
  theme?: number;
}

export default function Preview({ build, caption, error, loading, raster, requested, t, theme }: PreviewProps) {
  const id = useId().replace(/:/g, '');
  const [mode, setMode] = useState('stack');
  const [index, setIndex] = useState(0);
  const count = build?.parts.length ?? 0;
  const sheet = Math.min(count - 1, index);
  const width = (build?.widthMm ?? 0) * SCENE_PER_MM;
  const height = (build?.heightMm ?? 0) * SCENE_PER_MM;
  const spread = mode === 'spread';
  const paths = mode === 'paths';
  const dx = spread ? width * 0.3 : 0;
  const dy = spread ? height * 0.24 : 0;
  const depth = Math.min((build?.parts[0].thickness ?? 0) * SCENE_PER_MM, Math.min(width, height) * 0.04);

  return (
    <div className={styles.preview}>
      <div className={styles.bar}>
        <Segmented
          block
          disabled={!raster}
          onChange={setMode}
          options={[
            { label: t.assembled, value: 'stack' },
            { label: t.expanded, value: 'spread' },
            { label: t.cut, value: 'paths' },
            { label: t.input, value: 'source' },
          ]}
          value={mode}
        />
      </div>
      <div className={styles.artwork}>
        {loading ? (
          <Spin />
        ) : raster && mode === 'source' ? (
          <Original raster={raster} />
        ) : build ? (
          <svg aria-label={caption} role="img" viewBox={`0 0 ${width + (count - 1) * dx} ${height + (count - 1) * dy}`}>
            {!paths && (
              <defs>
                <filter colorInterpolationFilters="sRGB" height="140%" id={id} width="140%" x="-20%" y="-20%">
                  <feDropShadow
                    dx={depth * 0.12}
                    dy={depth * 0.28}
                    floodColor="#221911"
                    floodOpacity="0.42"
                    stdDeviation={depth * 0.32}
                  />
                </filter>
                {build.parts.map(({ color }, i) => (
                  <linearGradient id={`${id}-${i}`} key={i} x1="0" x2="0.6" y1="0" y2="1">
                    <stop stopColor={`color-mix(in srgb, ${color} 91%, white)`} />
                    <stop offset="0.48" stopColor={color} />
                    <stop offset="1" stopColor={`color-mix(in srgb, ${color} 92%, black)`} />
                  </linearGradient>
                ))}
              </defs>
            )}
            {build.parts.map(({ color, cuts }, i) =>
              paths && sheet !== i ? null : (
                <path
                  className={paths ? styles.path : styles.panel}
                  d={cuts.map((k) => build.cut[k]).join(' ')}
                  fill={paths ? 'none' : `url(#${id}-${i}) ${color}`}
                  fillRule="evenodd"
                  filter={paths ? undefined : `url(#${id})`}
                  key={i}
                  transform={`translate(${i * dx},${i * dy})`}
                  vectorEffect="non-scaling-stroke"
                />
              ),
            )}
          </svg>
        ) : !error && theme !== undefined && theme >= 0 ? (
          <div className={styles.concept}>
            <ThemeImage index={theme} />
            <strong>{t.themes[theme]}</strong>
            <span>{t.concept}</span>
          </div>
        ) : (
          <span>{error || t.pending}</span>
        )}
      </div>
      {build && (
        <>
          <div className={styles.metrics} role="status">
            {caption}
          </div>
          <div className={styles.strip}>
            {build.parts.map(({ color, name }, i) => (
              <button
                aria-label={name}
                aria-pressed={paths && sheet === i}
                key={name}
                onClick={() => {
                  setIndex(i);
                  setMode('paths');
                }}
                title={name}
                type="button"
              >
                <svg aria-hidden viewBox={`0 0 ${width} ${height}`}>
                  <path d={build.pages[i].map((k) => build.cut[k]).join(' ')} fill={color} fillRule="evenodd" />
                </svg>
                {i + 1}
              </button>
            ))}
          </div>
          <div className={styles.note}>
            {count < requested && <div>{t.skipped}</div>}
            {build.removed > 0 && (
              <div>
                {build.removed} {t.removed}
              </div>
            )}
            {build.bridges > 0 && (
              <div>
                {build.bridges} {t.bridges}
              </div>
            )}
            {paths ? build.parts[sheet].name : t.select} {t.hint}
          </div>
        </>
      )}
    </div>
  );
}
