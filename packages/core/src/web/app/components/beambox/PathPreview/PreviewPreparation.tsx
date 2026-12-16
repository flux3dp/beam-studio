import React from 'react';

import type { PreviewProgress } from '@core/app/actions/beambox/export/parserOperation';
import useI18n from '@core/helpers/useI18n';

import styles from './PreviewPreparation.module.scss';

export interface Preparation {
  cancelling?: boolean;
  percentage?: number;
  stage: Parameters<PreviewProgress>[0];
}

interface Props {
  onCancel: () => void;
  progress: Preparation;
}

// One reusable mask per column. Phases start mid-cycle so even a brief preview
// shows a complete wave. Progress updates reuse the same elements.
const columnCount = 72;
const columnsPerCycle = 32;
const wave = Array.from({ length: columnCount }, (_, index) => (
  <span
    className={styles.column}
    key={index}
    style={{ '--phase': (index - columnCount) / columnsPerCycle - 0.25 } as React.CSSProperties}
  />
));

function PreviewPreparation({ onCancel, progress: { cancelling, percentage, stage } }: Props) {
  const { alert, beambox, message } = useI18n();
  const lang = beambox.path_preview;
  const label = cancelling
    ? message.cancelling
    : {
        plan: lang.calculating_paths,
        prepare: lang.preparing_preview,
        render: lang.rendering_paths,
        upload: beambox.popup.progress.uploading,
      }[stage];
  const step = { plan: 2, prepare: 1, render: 3, upload: 1 }[stage];

  return (
    <div className={styles.preparation} data-stage={stage} id="path-preview-preparation">
      <div aria-hidden="true" className={styles.field}>
        <div className={styles.wave}>{wave}</div>
      </div>
      <div className={styles.readout}>
        <div className={styles.heading}>
          <span role="status">{label}</span>
          <span aria-hidden="true" className={styles.counter}>
            {!cancelling && (percentage === undefined ? `${step} / 3` : `${percentage}%`)}
          </span>
        </div>
        <div
          aria-label={label}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={percentage}
          aria-valuetext={!cancelling && percentage === undefined ? `${step} / 3` : undefined}
          className={styles.meter}
          role="progressbar"
        >
          {percentage !== undefined ? (
            <span>
              <span style={{ width: `${percentage}%` }} />
            </span>
          ) : (
            [1, 2, 3].map((i) => (
              <span key={i}>{i <= step && <span className={i === step ? styles.pending : undefined} />}</span>
            ))
          )}
        </div>
        <button className={styles.cancel} disabled={cancelling} onClick={onCancel} type="button">
          {alert.cancel}
        </button>
      </div>
    </div>
  );
}

export default PreviewPreparation;
