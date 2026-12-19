import React, { useState } from 'react';

import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Progress, Segmented, Spin } from 'antd';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';

import type { Labels } from './labels';
import { mm } from './labels';
import styles from './ModelSlicer.module.scss';
import type { ModelPlan, Progress as SliceProgress } from './types';
import { TILT } from './types';

type View = 'layer' | 'sheet' | 'spread' | 'stack';

interface ArtProps {
  layer: number;
  page: number;
  plan: ModelPlan;
  title: string;
  view: View;
}

function Drawing({ layer, page, plan, title, view }: ArtProps) {
  const {
    build,
    count,
    labels,
    layers,
    size: [width, depth],
  } = plan;
  const thickness = plan.actual / count;

  if (view === 'sheet') {
    const { cut, heightMm, pages, widthMm } = build;
    const text = Math.max(widthMm, heightMm) / 38;

    return (
      <svg aria-label={title} role="img" viewBox={[-1, -1, widthMm + 2, heightMm + 2].join(' ')}>
        <rect fill="white" height={heightMm} width={widthMm} />
        <g transform={'scale(' + 1 / SCENE_PER_MM + ')'}>
          {pages[page].map((i) => (
            <path d={cut[i]} fill="none" key={i} stroke="#bf4432" vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        {labels
          .filter((label) => label.page === page)
          .map(({ height, name, width, x, y }) => (
            <g key={name}>
              <title>{name}</title>
              <text
                dominantBaseline="middle"
                fill="#443626"
                fontSize={Math.min(text, height * 0.7, width / (name.length * 0.75))}
                textAnchor="middle"
                x={x}
                y={y}
              >
                {name}
              </text>
            </g>
          ))}
      </svg>
    );
  }

  if (view === 'layer') {
    return (
      <svg aria-label={title} role="img" viewBox={[-width / 2 - 1, -depth / 2 - 1, width + 2, depth + 2].join(' ')}>
        <path
          d={layers[layer].face}
          fill="#f2d5ac"
          fillRule="evenodd"
          stroke="#a3412a"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }

  const step = view === 'spread' ? thickness + Math.min(6, 2 * thickness) : thickness;
  const extent = (count - 1) * step;

  return (
    <svg
      aria-label={title}
      role="img"
      viewBox={[
        -width / 2 - 1,
        (-depth * TILT) / 2 - extent - 1,
        width + 2,
        depth * TILT + extent + thickness + 2,
      ].join(' ')}
    >
      {layers.map(({ face, wall }, i) => (
        <g key={i} transform={'translate(0 ' + -i * step + ') scale(1 ' + TILT + ')'}>
          <path d={wall} fill={i % 2 ? '#b7804f' : '#d19c65'} />
          <path
            d={face}
            fill={i % 2 ? '#f1d0a1' : '#f8dfba'}
            fillRule="evenodd"
            stroke="#845933"
            strokeWidth={0.6}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
    </svg>
  );
}

interface PreviewProps {
  error?: string;
  plan?: ModelPlan;
  progress?: SliceProgress;
  t: Labels;
}

const views: View[] = ['stack', 'spread', 'layer', 'sheet'];

export default function Preview({ error, plan, progress, t }: PreviewProps) {
  const [view, setView] = useState<View>('stack');
  const [index, setIndex] = useState({ layer: 0, sheet: 0 });
  const page = Math.min(index.sheet, (plan?.sheets ?? 1) - 1);
  const layer = Math.min(index.layer, (plan?.count ?? 1) - 1);
  const active = view === 'sheet' ? page : layer;
  const max = (view === 'sheet' ? plan?.sheets : plan?.count) ?? 1;
  const select = (value: number) => setIndex({ ...index, [view]: value });
  const dimensions =
    plan &&
    (view === 'sheet'
      ? [plan.build.widthMm, plan.build.heightMm]
      : view === 'layer'
        ? plan.layers[layer].size
        : [...plan.size, plan.actual]);
  const title = t[view] + ' · ' + (dimensions?.map(mm).join(' × ') ?? '') + ' mm';

  return (
    <div className={styles.preview}>
      <Segmented<View>
        block
        onChange={(next) => {
          if (next === 'sheet' && view === 'layer') {
            const sheet = plan?.labels.find((label) => label.layer === layer + 1)?.page;

            if (sheet !== undefined) setIndex({ ...index, sheet });
          }

          setView(next);
        }}
        options={views.map((value) => ({ label: t[value], value }))}
        value={view}
      />
      <div className={styles.artwork} data-plan="model-slicer">
        {error ? (
          <span className={styles.error} role="alert">
            {error}
          </span>
        ) : plan ? (
          <Drawing layer={layer} page={page} plan={plan} title={title} view={view} />
        ) : (
          <div role="status">
            {progress ? (
              <>
                {t.progress} · {progress.axis} {progress.layer}/{progress.count}
                <Progress percent={Math.round((progress.layer / progress.count) * 100)} showInfo={false} />
              </>
            ) : (
              <>
                <Spin delay={200} /> {t.read}
              </>
            )}
          </div>
        )}
      </div>
      {plan && (
        <div className={styles.caption}>
          {(view === 'layer' || view === 'sheet') && (
            <div className={styles.navigator}>
              <Button
                aria-label={'− ' + t[view]}
                disabled={active === 0}
                icon={<LeftOutlined />}
                onClick={() => select(active - 1)}
                type="text"
              />
              <input
                aria-label={t[view]}
                disabled={max === 1}
                max={max}
                min={1}
                onChange={(e) => select(Number(e.target.value) - 1)}
                type="range"
                value={active + 1}
              />
              <span>
                {active + 1} / {max}
              </span>
              <Button
                aria-label={'+ ' + t[view]}
                disabled={active === max - 1}
                icon={<RightOutlined />}
                onClick={() => select(active + 1)}
                type="text"
              />
            </div>
          )}
          <strong>{dimensions?.map(mm).join(' × ')} mm</strong>
          <span>
            {t.count} {plan.count} · {t.piece} {plan.build.parts.length} · {t.sheets} {plan.sheets}
          </span>
          {plan.sheets > 1 && <span className={styles.notice}>{t.hidden}</span>}
        </div>
      )}
    </div>
  );
}
