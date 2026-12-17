import React, { useLayoutEffect, useRef } from 'react';

import { ArrowRightOutlined } from '@ant-design/icons';

import useI18n from '@core/helpers/useI18n';

import type { BitmapStamp } from '../bitmap';
import { sampleContact } from '../contact';

import styles from './Content.module.scss';

export interface ProofProps {
  bitmap?: BitmapStamp | null;
  onView?: (mode: '3d' | 'imprint') => void;
}

function paintProof(die: HTMLCanvasElement, paper: HTMLCanvasElement, bitmap: BitmapStamp) {
  const { mm } = bitmap;
  const scale = Math.min(336 / mm.width, 198 / mm.height);
  const width = Math.max(1, Math.round(mm.width * scale));
  const height = Math.max(1, Math.round(mm.height * scale));

  die.width = paper.width = width;
  die.height = paper.height = height;

  const face = die.getContext('2d');
  const print = paper.getContext('2d');

  if (!face || !print) return;

  const black = face.createImageData(width, height);
  const red = print.createImageData(width, height);
  const mask = sampleContact(bitmap, width, height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const coverage = mask[y * width + x];
      const a = 4 * (y * width + x);
      const b = 4 * (y * width + width - 1 - x);

      black.data[a] = coverage;
      black.data[a + 1] = coverage;
      black.data[a + 2] = coverage;
      black.data[a + 3] = 255;
      red.data[b] = 191;
      red.data[b + 1] = 51;
      red.data[b + 2] = 44;
      red.data[b + 3] = coverage;
    }
  }

  face.putImageData(black, 0, 0);
  print.putImageData(red, 0, 0);
}

export default function Proof({ bitmap, onView }: ProofProps) {
  const t = useI18n().support.stamp_ui;
  const die = useRef<HTMLCanvasElement>(null);
  const print = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    if (bitmap && die.current && print.current) paintProof(die.current, print.current, bitmap);
  }, [bitmap]);

  return (
    <div className={styles.proof}>
      <button disabled={!bitmap || !onView} onClick={() => onView?.('3d')} type="button">
        <span aria-hidden className={styles.thumbnail}>
          {bitmap ? <canvas ref={die} /> : '—'}
        </span>
        {t.die}
      </button>
      <ArrowRightOutlined aria-hidden />
      <button disabled={!bitmap || !onView} onClick={() => onView?.('imprint')} type="button">
        <span aria-hidden className={styles.thumbnail}>
          {bitmap ? <canvas ref={print} /> : '—'}
        </span>
        {t.imprint}
      </button>
    </div>
  );
}
