import React, { useEffect, useRef, useState } from 'react';

import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Checkbox } from 'antd';

import ApplyButton from './ApplyButton';
import type { RepairPlan } from './repair';
import styles from './RepairPreview.module.scss';

interface RepairPreviewProps {
  initialIndex?: number;
  onApply: (selection: number[], original: boolean) => void;
  onCancel: () => void;
  plan: Omit<RepairPlan, 'selected'>;
  zh: boolean;
}

type Site = RepairPlan['sites'][number];

const mm = (value: number) => Number(value.toFixed(3)) + ' mm';
const distance = (value: number) => (value > 0 && value < 0.001 ? '< 0.001 mm' : mm(value));

// A loop may extend its entire length to one side of the crossing. For
// duplicates the reference point is the centre of the contour's bounds.
function framing(site: Site, overview: boolean) {
  const { center, kind, size, span } = site;
  const { x, y } = overview && center ? center : site;
  const unit = Math.max(size, 0.001);
  const radius = {
    close: unit * 1.6,
    duplicates: unit * 0.65,
    self: unit * 1.15,
    separate: overview && span ? span * (center ? 0.58 : 1.1) : unit * 2.5,
    trim: unit * 1.35,
  }[kind];

  return { radius, viewBox: [x - radius, y - radius, radius * 2, radius * 2].join(' ') };
}

export default function RepairPreview({ initialIndex = 0, onApply, onCancel, plan, zh }: RepairPreviewProps) {
  const { sites } = plan;
  const [index, setIndex] = useState(initialIndex);
  const [overview, setOverview] = useState(false);
  const [checked, setChecked] = useState(() => sites.map(() => true));
  const active = useRef<HTMLDivElement>(null);
  const current = Math.max(0, Math.min(index, sites.length - 1));
  const site = sites[current];
  const selection = sites.flatMap((_, i) => (checked[i] ? [i] : []));
  const multiple = sites.length > 1;
  const t = (tw: string, en: string) => (zh ? tw : en);

  useEffect(() => {
    active.current?.scrollIntoView?.({ block: 'nearest' });
  }, [current]);

  if (!site) return null;

  const { dropped, from, kept, kind, removed, size, to, x, y } = site;
  const duplicate = kind === 'duplicates';
  const { radius, viewBox } = framing(site, overview);
  const names = {
    close: t('接合缺口', 'Close gap'),
    duplicates: t('移除重複切線', 'Remove duplicate cuts'),
    self: t('修復自交輪廓', 'Repair self-intersection'),
    separate: t('分開交疊零件', 'Separate parts'),
    trim: t('修剪多餘短線', 'Trim excess line'),
  };
  const captions = {
    close: [t('缺口', 'Gap') + ' · ' + distance(size), t('已接合', 'Gap closed')],
    duplicates: [t(`重合 ${dropped.length + 1} 條`, `${dropped.length + 1} overlapping cuts`), t('保留 1 條', '1 cut')],
    self: [t('自交小圈', 'Crossing loop') + ' · ' + distance(size), t('小圈已移除', 'Loop removed')],
    separate: [t('零件交疊', 'Overlap'), t('平移', 'Move') + ' · ' + distance(size)],
    trim: [t('多餘短線', 'Excess') + ' · ' + distance(size), t('短線已修剪', 'Trimmed')],
  }[kind];
  const inspect = (next: number) => {
    setIndex(next);
    setOverview(false);
  };
  const toggle = (i: number) => setChecked((prev) => prev.map((value, n) => (n === i ? !value : value)));
  const compare = (original: boolean) => {
    const heading = original ? t('修復前', 'Before') : t('修復後', 'After');
    const detail = captions[original ? 0 : 1];
    const accent = original ? styles.removed : styles.retained;
    // The gap segment is added on the right. Never draw it as an existing cut on the left.
    const highlight = kind === 'close' ? !original : original;

    return (
      <section className={styles.preview}>
        <div className={styles.caption}>
          <strong>{heading}</strong>
          <span className={accent}>{detail}</span>
        </div>
        <svg
          aria-label={heading + ' · ' + detail}
          fill="none"
          role="img"
          strokeLinecap="round"
          strokeLinejoin="round"
          viewBox={viewBox}
        >
          <path
            d={original ? from : to}
            stroke={original ? 'currentColor' : 'var(--craft-accent)'}
            strokeWidth={2}
            vectorEffect="non-scaling-stroke"
          />
          {highlight && removed && (
            <g className={accent}>
              <path
                d={removed}
                fill={kind === 'self' || kind === 'separate' ? 'currentColor' : 'none'}
                fillOpacity={0.12}
                stroke="currentColor"
                strokeOpacity={0.16}
                strokeWidth={10}
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={removed}
                stroke="currentColor"
                strokeDasharray={duplicate ? '7 5' : undefined}
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )}
          {(kind === 'self' || kind === 'separate') && (
            <circle
              className={accent}
              cx={x}
              cy={y}
              r={radius * 0.09}
              stroke="currentColor"
              strokeDasharray="3 3"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </section>
    );
  };

  return (
    <div className={styles.repair}>
      <div className={styles.content}>
        <section className={styles.main}>
          <div className={styles.heading}>
            <strong>{names[kind]}</strong>
            {multiple ? (
              <>
                {!checked[current] && <span>{t('未勾選', 'Not selected')}</span>}
                <div className={styles.stepper}>
                  <Button
                    aria-label={t('上一處', 'Previous location')}
                    icon={<LeftOutlined />}
                    onClick={() => inspect((current + sites.length - 1) % sites.length)}
                  />
                  <span aria-live="polite">
                    {current + 1} / {sites.length}
                  </span>
                  <Button
                    aria-label={t('下一處', 'Next location')}
                    icon={<RightOutlined />}
                    onClick={() => inspect((current + 1) % sites.length)}
                  />
                </div>
              </>
            ) : (
              <Checkbox checked={checked[current]} onChange={() => toggle(current)}>
                {t('套用此修復', 'Include this repair')}
              </Checkbox>
            )}
          </div>
          <div className={styles.comparison}>
            {compare(true)}
            {compare(false)}
          </div>
          <div className={styles.details}>
            <div className={styles.lines}>
              <span className={styles.retained}>
                {duplicate ? t('保留', 'Keep') + ' · ' : ''}
                {kept}
              </span>
              {duplicate && (
                <span className={styles.removed}>
                  {t('移除', 'Remove')} · {dropped.join(zh ? '、' : ', ')}
                </span>
              )}
            </div>
            {kind === 'separate' && site.span && (
              <Button onClick={() => setOverview(!overview)} size="small">
                {overview ? t('局部放大', 'Zoom to overlap') : t('顯示整件', 'Fit parts')}
              </Button>
            )}
            <span className={styles.location}>
              X {mm(x)} · Y {mm(y)}
            </span>
          </div>
        </section>
        {multiple && (
          <aside className={styles.sidebar}>
            <div className={styles.heading}>
              <strong>{t('修復項目', 'Repairs')}</strong>
              <Button onClick={() => setChecked(sites.map(() => true))} size="small" type="link">
                {t('全選', 'Select all')}
              </Button>
              <Button onClick={() => setChecked(sites.map(() => false))} size="small" type="link">
                {t('全不選', 'Clear all')}
              </Button>
            </div>
            <div className={styles.list}>
              {sites.map((item, i) => (
                <div className={styles.row} key={i} ref={i === current ? active : undefined}>
                  <Checkbox
                    aria-label={t('選取', 'Select') + ' ' + (i + 1) + ' · ' + item.kept}
                    checked={checked[i]}
                    onChange={() => toggle(i)}
                  />
                  <button aria-pressed={current === i} onClick={() => inspect(i)} type="button">
                    <strong>
                      {i + 1} · {names[item.kind]}
                    </strong>
                    <span>
                      {item.kept} ·{' '}
                      {item.kind === 'duplicates' ? '× ' + (item.dropped.length + 1) : distance(item.size)}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>
      <div className={styles.footer}>
        <div aria-live="polite" className={styles.scope}>
          <strong>
            {selection.length
              ? t(`套用選取的 ${selection.length} 項`, `${selection.length} selected`)
              : t('請選取修復項目', 'Select a repair to apply')}
          </strong>
          {selection.length < sites.length && <span>{t('未選項目會保留', 'Unchecked items stay unchanged.')}</span>}
          {selection.length === sites.length && sites.every((item) => item.kind === 'duplicates') && (
            <span>
              {t('全圖輪廓', 'Total contours')} {plan.before} → {plan.after}
            </span>
          )}
        </div>
        <Button onClick={onCancel}>{t('返回檢查', 'Back to inspection')}</Button>
        <ApplyButton disabled={!selection.length} onApply={(original) => onApply(selection, original)} zh={zh} />
      </div>
    </div>
  );
}
