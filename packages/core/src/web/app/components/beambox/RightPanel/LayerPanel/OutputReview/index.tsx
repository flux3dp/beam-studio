import React, { useLayoutEffect, useRef, useState } from 'react';

import { ArrowLeftOutlined, LockOutlined, WarningOutlined } from '@ant-design/icons';
import { sprintf } from 'sprintf-js';

import { getSessionKey } from '@core/app/components/ObjectList/projection';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import Marker from './Marker';
import styles from './OutputReview.module.scss';
import type { ReviewRow } from './review';
import { useReview } from './useReview';

interface OutputReviewProps {
  onClose: (layer?: SVGGElement) => void;
}

const Results = ({ isCurrent, onClose, rows }: NonNullable<ReturnType<typeof useReview>> & OutputReviewProps) => {
  const { beambox, object_list: objects, output_review: t } = useI18n();
  const labels = beambox.right_panel.laser_panel;
  const inch = useStorageStore((state) => state.isInch);
  const [marker, setMarker] = useState<null | { target: Element }>(null);
  const [lastTarget, setLastTarget] = useState<Element | null>(null);

  useLayoutEffect(() => {
    if (!marker) return undefined;

    const timeout = window.setTimeout(() => setMarker(null), 2400);

    return () => window.clearTimeout(timeout);
  }, [marker]);

  const renderIssue = (row: ReviewRow) => {
    const { outside } = row;

    if (outside.length === 0) return null;

    const next = lastTarget ? (outside.indexOf(lastTarget) + 1) % outside.length : 0;
    const target = outside[next];

    return (
      <div className={styles.issue}>
        <WarningOutlined aria-hidden />
        {t.outside}
        <button
          onClick={() => {
            if (!isCurrent(row, target)) return;

            setMarker({ target });
            setLastTarget(target);
          }}
          type="button"
        >
          {t.locate}
          {outside.length > 1 && ` ${next + 1}/${outside.length}`}
        </button>
      </div>
    );
  };

  return (
    <>
      <div className={styles.note}>{t.hint}</div>
      <div className={styles.counts} role="status">
        {(['expected', 'excluded', 'unknown'] as const).map((status) => (
          <span key={status}>
            {t[status]} <strong>{rows.filter((row) => row.status === status).length}</strong>
          </span>
        ))}
      </div>
      <div aria-hidden className={styles.labels}>
        <span>{labels.strength}</span>
        <span>{labels.speed}</span>
        <span>{labels.repeat}</span>
      </div>
      <ul className={styles.layers}>
        {rows.map((row) => {
          const { group, locked, missingVectors, name, partial, power, reasons, repeat, speed, status } = row;
          const velocity =
            speed === undefined
              ? '—'
              : inch
                ? `${units.convertUnit(speed, 'inch', 'mm', 2)} in/s`
                : `${units.convertUnit(speed, 'mm', 'mm', 1)} mm/s`;

          return (
            <li data-status={status} key={getSessionKey(group)}>
              <button
                aria-label={
                  locked ? `${t.view_layer} · ${name} · ${objects.layer_locked}` : `${t.view_layer} · ${name}`
                }
                className={styles.name}
                onClick={() => {
                  if (isCurrent(row)) onClose(group);
                }}
                title={t.view_layer}
                type="button"
              >
                {locked && <LockOutlined aria-hidden />}
                {name}
              </button>
              <div className={styles.status}>
                {[t[status], ...reasons.map((reason) => (reason === 'hidden' ? objects.layer_hidden : t[reason]))].join(
                  ' · ',
                )}
              </div>
              <dl className={styles.values}>
                <dt>{labels.strength}</dt>
                <dd>{power === undefined ? '—' : `${power}%`}</dd>
                <dt>{labels.speed}</dt>
                <dd>{velocity}</dd>
                <dt>{labels.repeat}</dt>
                <dd>{repeat ?? '—'}</dd>
              </dl>
              {renderIssue(row)}
              {missingVectors && (
                <div className={styles.issue}>
                  <WarningOutlined aria-hidden />
                  {t.missing_vectors}
                  <button
                    onClick={() => {
                      if (isCurrent(row)) onClose(group);
                    }}
                    type="button"
                  >
                    {t.view_layer}
                  </button>
                </div>
              )}
              {partial && <div className={styles.issue}>{t.partial}</div>}
            </li>
          );
        })}
      </ul>
      {marker && <Marker key={getSessionKey(marker.target)} target={marker.target} />}
    </>
  );
};

const OutputReview = ({ onClose }: OutputReviewProps) => {
  const { beambox, output_review: t } = useI18n();
  const { activeCanvasId, canvases } = useCanvasesStore();
  const index = canvases.findIndex(({ id }) => id === activeCanvasId);
  const name = canvases[index]?.name || sprintf(beambox.right_panel.canvas_panel.default_name, index + 1);
  const back = useRef<HTMLButtonElement>(null);
  const summary = useReview(onClose);

  useLayoutEffect(() => {
    back.current?.focus();
  }, []);

  return (
    <section
      aria-label={t.title}
      className={styles.review}
      id="output-review"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;

        event.stopPropagation();
        event.preventDefault();
        onClose();
      }}
    >
      <header>
        <button
          aria-label={beambox.right_panel.layer_panel.layers.layers}
          className={styles.toggle}
          onClick={() => onClose()}
          ref={back}
          type="button"
        >
          <ArrowLeftOutlined aria-hidden />
        </button>
        <strong>{t.title}</strong>
        <span title={name}>{name}</span>
      </header>
      <div className={styles.content}>
        {summary ? <Results {...summary} onClose={onClose} /> : <div role="status">{t.checking}</div>}
      </div>
    </section>
  );
};

export default OutputReview;
