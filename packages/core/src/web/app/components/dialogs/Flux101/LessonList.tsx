import React from 'react';

import { CheckOutlined } from '@ant-design/icons';
import { Collapse, Tooltip } from 'antd';
import classNames from 'classnames';

import useI18n from '@core/helpers/useI18n';

import { CHAPTERS, CREDITS_PER_LESSON } from './catalog';
import styles from './LessonList.module.scss';
import { continueLessonId, isChapterComplete, isLessonComplete, useFlux101Bucket, WATCHED_RATIO } from './progress';

interface LessonListProps {
  currentId: string;
  onSelect: (lessonId: string) => void;
}

const fmt = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Shortest arc drawn for a started lesson, so a few seconds of watching still shows as a dot on the ring. */
const MIN_ARC = 0.06;

// Every glyph below is drawn on one 20-unit grid and scales with it, so it stays centred at any size.
const CheckMark = (): React.JSX.Element => <path className={styles.check} d="M6.5 10.25 8.75 12.5 13.5 7.75" />;

interface LessonStatusProps {
  complete: boolean;
  label?: string;
  next: boolean;
  /** how much of the watching that completes the lesson is done, 0–1 */
  share: number;
}

/**
 * The lesson's status disc: a blue check once complete, otherwise a ring that fills as the lesson is
 * watched, with a play triangle on the lesson to watch next (and on a row under the pointer).
 * The triangle's centroid, not its bounding box, sits on the disc's centre: its box is 0.85 units right
 * of centre, about 1/7 of its width. A box-centred triangle looks pushed to the left.
 */
const LessonStatus = ({ complete, label, next, share }: LessonStatusProps): React.JSX.Element => (
  <svg
    aria-hidden={label ? undefined : true}
    aria-label={label}
    className={classNames(styles.status, { [styles.next]: next })}
    role={label ? 'img' : undefined}
    viewBox="0 0 20 20"
  >
    {complete ? (
      <>
        <circle className={styles.disc} cx="10" cy="10" r="9" />
        <CheckMark />
      </>
    ) : (
      <>
        <circle className={styles.track} cx="10" cy="10" r="8.25" />
        {share > 0 && (
          <circle
            className={styles.arc}
            cx="10"
            cy="10"
            pathLength={100}
            r="8.25"
            style={{ strokeDasharray: `${(Math.max(share, MIN_ARC) * 100).toFixed(1)} 100` }}
            transform="rotate(-90 10 10)"
          />
        )}
        <path className={styles.play} d="M8.3 7.05 13.4 10 8.3 12.95Z" />
      </>
    )}
  </svg>
);

const LessonList = ({ currentId, onSelect }: LessonListProps): React.JSX.Element => {
  const t = useI18n().flux_101;
  const bucket = useFlux101Bucket();
  const nextId = continueLessonId(bucket);

  const items = CHAPTERS.map((ch) => {
    const done = ch.lessons.filter((l) => isLessonComplete(bucket, l.id)).length;
    const full = isChapterComplete(bucket, ch);

    return {
      children: ch.lessons.map((l) => {
        const progress = bucket.lessons[l.id];
        const complete = isLessonComplete(bucket, l.id);
        const watched = complete && progress?.completedVia === 'watched';
        const next = !complete && l.id === nextId;
        const share = complete ? 0 : Math.min((progress?.playedSec ?? 0) / (WATCHED_RATIO * l.durationSec), 1);
        const statusLabel = complete
          ? t.completed
          : [next && t.up_next, share > 0 && t.in_progress].filter(Boolean).join(', ') || undefined;
        const current = l.id === currentId;

        return (
          <div
            aria-current={current || undefined}
            className={classNames(styles.lesson, { [styles.current]: current })}
            key={l.id}
            onClick={() => onSelect(l.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault(); // Space would scroll the list
                onSelect(l.id);
              }
            }}
            role="button"
            tabIndex={0}
          >
            <LessonStatus complete={complete} label={statusLabel} next={next} share={share} />
            <span className={styles.id}>{l.id}</span>
            <span className={styles.name}>{t.lessons[l.id]}</span>
            <span className={styles.meta}>
              {watched && (
                <Tooltip title={progress.creditGranted ? undefined : t.credit_pending}>
                  <span className={classNames(styles.credit, { [styles.granted]: progress.creditGranted })}>
                    +{CREDITS_PER_LESSON}
                  </span>
                </Tooltip>
              )}
              {complete && !watched && (
                <Tooltip title={t.marked_done_hint}>
                  <span className={classNames(styles.credit, styles.marked)}>
                    <CheckOutlined />
                  </span>
                </Tooltip>
              )}
              <span className={styles.duration}>{fmt(l.durationSec)}</span>
            </span>
          </div>
        );
      }),
      key: ch.id,
      label: (
        <div className={styles.chapter}>
          <span aria-hidden className={styles.badge}>
            {full ? (
              <svg viewBox="0 0 20 20">
                <CheckMark />
              </svg>
            ) : (
              <span className={styles.digit}>{ch.id.replace('ch', '')}</span>
            )}
          </span>
          <span className={styles.chapterName}>{t.chapters[ch.id]}</span>
          <span className={styles.progress}>
            {full && (
              <span aria-label={t.badges[ch.id]} className={styles.emoji} role="img" title={t.badges[ch.id]}>
                {ch.badgeEmoji}
              </span>
            )}
            {done}/{ch.lessons.length}
          </span>
        </div>
      ),
    };
  });

  return (
    <Collapse
      className={styles.collapse}
      defaultActiveKey={CHAPTERS.map((c) => c.id)}
      expandIconPosition="end"
      ghost
      items={items}
      size="small"
    />
  );
};

export default LessonList;
