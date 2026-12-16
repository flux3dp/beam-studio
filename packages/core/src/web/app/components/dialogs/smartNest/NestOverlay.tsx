import React, { useSyncExternalStore } from 'react';

import { createPortal } from 'react-dom';

import workareaManager from '@core/app/svgedit/workarea';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';

import styles from '../SvgNestButtons.module.scss';

import { stockPath } from './cameraStock';
import type { NestReport } from './placement';
import type { Stock } from './stock';

const subscribe = (refresh: () => void) => {
  const events = eventEmitterFactory.createEventEmitter('canvas');

  events.on('zoom-changed', refresh);

  return () => events.off('zoom-changed', refresh);
};

// The selector overlay uses screen units and is excluded from save, export,
// thumbnails and undo. It remains transparent to selection and canvas gestures.
export function NestOverlay({ report, stock }: { report: NestReport | null; stock?: Stock }) {
  const zoom = useSyncExternalStore(subscribe, () => workareaManager.zoomRatio);
  const parent = document.getElementById('selectorParentGroup');

  if (!parent) return null;

  return createPortal(
    <g
      aria-hidden
      className={styles.overlay}
      id="nest-placement-overlay"
      pointerEvents="none"
      transform={'scale(' + zoom + ')'}
    >
      {stock && <path d={stockPath(stock)} fillRule="evenodd" vectorEffect="non-scaling-stroke" />}
      {report?.type === 'ready' &&
        report.outlines.map((outline, index) => (
          <path
            className={styles.partOutline}
            d={stockPath({ holes: report.cutouts?.[index] ?? [], outline })}
            fillRule="evenodd"
            key={index}
            vectorEffect="non-scaling-stroke"
          />
        ))}
    </g>,
    parent,
  );
}
