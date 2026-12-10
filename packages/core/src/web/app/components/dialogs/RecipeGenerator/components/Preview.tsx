import React from 'react';

import classNames from 'classnames';

import { PreviewHeading } from '@core/app/components/Generators/GeneratorDialog';
import useI18n from '@core/helpers/useI18n';

import { PREVIEW_COLORS, SCENE_PER_MM } from '../constants';
import type { Dimensions, RecipeBuild } from '../types';

import styles from './Preview.module.scss';

/** 90 → "90", 90.5 → "90.5" */
const formatMm = (mm: number): string => String(Math.round(mm * 10) / 10);

interface PreviewProps {
  /** The newest successful build, drawn at fit-to-panel scale */
  build: null | RecipeBuild;
  /** Size from the form; falls back to the drawn build's size when the form has no valid size */
  dimensions: Dimensions | null;
  /** The drawing no longer matches the form, which cannot be built: dimmed and labelled */
  isStale: boolean;
  /** What the dialog is waiting for, announced politely */
  status: null | string;
  /** Name of the recipe, e.g. Coaster Generator, for the drawing's text alternative */
  subject: string;
}

/**
 * The exact geometry that Import adds: engraved parts filled, cut contours dashed (they are continuous
 * on the canvas), with the physical size.
 */
const Preview = ({ build, dimensions, isStale, status, subject }: PreviewProps): React.JSX.Element => {
  const { generators: tGenerators, recipe_generator: t } = useI18n();
  const size = dimensions ?? build;
  const sizeText = size ? `${formatMm(size.widthMm)} × ${formatMm(size.heightMm)}\u00A0mm` : '';
  const heading = isStale && build ? t.previous_preview : tGenerators.general.design_preview;
  const width = (build?.widthMm ?? 0) * SCENE_PER_MM;
  const height = (build?.heightMm ?? 0) * SCENE_PER_MM;
  const pad = Math.max(width, height) * 0.04;
  const operations = build ? [build.engrave.length > 0 ? t.engrave : null, t.cut].filter(Boolean).join(', ') : '';

  return (
    <div className={styles.preview}>
      <PreviewHeading heading={heading}>{sizeText}</PreviewHeading>
      <div className={classNames(styles.canvas, { [styles.stale]: isStale })}>
        {build && (
          <svg
            aria-label={`${subject}, ${heading}: ${sizeText.replace('\u00A0', ' ')}. ${operations}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            viewBox={`${-pad} ${-pad} ${width + 2 * pad} ${height + 2 * pad}`}
          >
            {build.engrave.map((d, index) => (
              <path d={d} data-operation="engrave" fill={PREVIEW_COLORS.engrave} key={`engrave-${index}`} />
            ))}
            {build.cut.map((d, index) => (
              <path
                d={d}
                data-operation="cut"
                fill="none"
                key={`cut-${index}`}
                stroke={PREVIEW_COLORS.cut}
                strokeDasharray="4 3"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
        )}
      </div>
      <div className={styles.legend}>
        <span className={styles['legend-entry']}>
          <span className={styles['swatch-engrave']} />
          {t.engrave}
        </span>
        <span className={styles['legend-entry']}>
          <span className={styles['swatch-cut']} />
          {t.cut}
        </span>
      </div>
      <div className={styles.status} role="status">
        {status}
      </div>
    </div>
  );
};

export default Preview;
