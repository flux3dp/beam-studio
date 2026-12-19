import React, { useMemo, useState } from 'react';

import { AimOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Checkbox, Empty, InputNumber, Segmented, theme } from 'antd';

import type { ToolProps } from '../types';

import { resize, scan, stationaryEdges } from './geometry';
import styles from './Slots.module.scss';

const amount = (value: number) => String(Number(value.toFixed(3)));
const mm = (value: number) => amount(value) + ' mm';

export default function Slots({ bed, onApply, onTrial, pieces, zh }: ToolProps) {
  const { token } = theme.useToken();
  const t = (chinese: string, english: string) => (zh ? chinese : english);
  const selection = useMemo(() => pieces.filter((piece) => piece.selected), [pieces]);
  const [useSelection, setUseSelection] = useState(selection.length > 0);
  const source = useSelection ? selection : pieces;
  const addStationary = useMemo(() => stationaryEdges(pieces), [pieces]);
  const drawings = useMemo(() => scan(source), [source]);
  const [original, setOriginal] = useState<null | number>(3);
  const [target, setTarget] = useState<null | number>(4);
  const [tolerance, setTolerance] = useState<null | number>(0.1);
  const [fit, setFit] = useState<null | number>(0);
  const [depth, setDepth] = useState(true);
  const [width, setWidth] = useState(true);
  const [tab, setTab] = useState(true);
  const [excluded, setExcluded] = useState(new Set<string>());
  const [before, setBefore] = useState(false);
  const [focus, setFocus] = useState(0);
  const [zoom, setZoom] = useState(false);
  const slot = Number(((target ?? 0) + (fit ?? 0)).toFixed(4));
  const valid =
    [original, target, tolerance, slot].every(Number.isFinite) &&
    original !== null &&
    original > 0 &&
    target !== null &&
    target > 0 &&
    tolerance !== null &&
    tolerance >= 0 &&
    tolerance < original &&
    (!width || (fit !== null && slot > 0));
  const result = useMemo(
    () =>
      resize(
        valid ? drawings : [],
        {
          depth,
          original: original ?? 0,
          slot,
          tab,
          target: target ?? 0,
          tolerance: tolerance ?? 0,
          width,
        },
        excluded,
        bed,
        useSelection ? addStationary : undefined,
      ),
    [addStationary, useSelection, bed, depth, drawings, excluded, original, slot, tab, target, tolerance, valid, width],
  );
  const { changes, highlights, issue, shared, skipped } = result;
  const active = highlights.filter((item) => item.selected);
  const index = Math.min(focus, highlights.length - 1);
  const current = highlights[index];
  const trial = current?.selected && current.width ? current : active.find((item) => item.width);
  const total = Object.keys(changes).length;
  const toggle = (id: string) => {
    setExcluded((prev) => {
      const next = new Set(prev);

      if (next.has(id)) next.delete(id);
      else next.add(id);

      return next;
    });
  };
  const viewBox = useMemo(() => {
    let x = Infinity;
    let y = Infinity;
    let endX = -Infinity;
    let endY = -Infinity;
    const add = (u: number, v: number) => {
      x = Math.min(x, u);
      y = Math.min(y, v);
      endX = Math.max(endX, u);
      endY = Math.max(endY, v);
    };

    if (zoom && current) {
      current.feature.nodes.forEach((p) => add(p.x, p.y));
    } else {
      source.forEach((piece) => {
        add(piece.x, piece.y);
        add(piece.x + piece.width, piece.y + piece.height);
      });
    }

    const padding =
      Math.max(1, Math.max(endX - x, endY - y) * (zoom && current ? 0.38 : 0.08)) +
      Math.max(0, (target ?? 0) - (original ?? 0), slot - (original ?? 0)) +
      (tolerance ?? 0);

    return [x - padding, y - padding, endX - x + padding * 2, endY - y + padding * 2].join(' ');
  }, [current, original, slot, source, target, tolerance, zoom]);

  const fields = (
    label: string,
    value: null | number,
    change: (n: null | number) => void,
    min: number,
    step: number,
  ) => (
    <label className={styles.field}>
      {label}
      <InputNumber
        aria-label={label}
        formatter={(v, { input, userTyping }) => (userTyping ? input : v == null ? '' : amount(Number(v)))}
        min={min}
        onChange={change}
        precision={3}
        step={step}
        suffix="mm"
        value={value}
      />
    </label>
  );
  const label = { hole: t('矩形槽孔', 'Mortise'), slot: t('凹槽', 'Slot'), tab: t('凸榫', 'Tab') };
  const warning =
    issue &&
    {
      collapse: t('尺寸過大，會使鄰邊消失或反轉。', 'A neighboring edge would collapse or reverse.'),
      complex: t('輪廓過多，請縮小選取範圍。', 'Select fewer paths to check for crossings.'),
      cross: t(
        '調整後線段交叉，請減少變化量或排除該處。',
        'Lines would intersect. Reduce the change or exclude the joint.',
      ),
      outside: t('調整後超出工作範圍。', 'Adjusted joint is outside the work area.'),
    }[issue];

  const dimension = (value: number, end: number) => mm(value) + ' → ' + mm(current.selected ? end : value);
  const details =
    current &&
    [
      label[current.feature.kind],
      current.width && dimension(current.feature.width, slot),
      current.depth && dimension(current.feature.depth, target ?? 0),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className={styles.tool}>
      <div className={styles.preview}>
        <div className={styles.toolbar}>
          <Segmented
            onChange={(v) => setBefore(v === 'before')}
            options={[
              { label: t('調整前', 'Before'), value: 'before' },
              { label: t('調整後', 'After'), value: 'after' },
            ]}
            value={before ? 'before' : 'after'}
          />
          <div className={styles.selection}>
            <strong>
              {t('已選', 'Selected')} {active.length} / {highlights.length}
            </strong>
            <Button disabled={!excluded.size} onClick={() => setExcluded(new Set())} size="small">
              {t('全選', 'Select all')}
            </Button>
          </div>
        </div>
        <div className={styles.stage}>
          {!source.length ? (
            <Empty
              description={t('請先在畫布加入向量輪廓', 'Add vector outlines to the canvas first')}
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <svg
              aria-label={t('榫槽預覽', 'Joint preview')}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox={viewBox}
            >
              {source.map((piece) => (
                <path
                  d={before ? piece.d : (changes[piece.id] ?? piece.d)}
                  key={piece.id}
                  stroke={token.colorTextSecondary}
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {highlights.map(({ after, before: old, feature, selected }, i) => {
                const color = selected ? token.colorPrimary : token.colorTextDisabled;
                const line = before ? old : after;

                return (
                  <g
                    key={feature.id}
                    onClick={() => {
                      setFocus(i);
                      toggle(feature.id);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <title>
                      {label[feature.kind]} · {mm(feature.width)} × {mm(feature.depth)}
                    </title>
                    {!before && selected && old !== after && (
                      <path
                        d={old}
                        stroke={token.colorWarning}
                        strokeDasharray="4 3"
                        strokeWidth={2}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    {i === index && (
                      <path
                        d={line}
                        stroke={color}
                        strokeOpacity={0.2}
                        strokeWidth={12}
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                    <path d={line} stroke={color} strokeWidth={selected ? 2.5 : 2} vectorEffect="non-scaling-stroke" />
                    <path d={line} stroke="transparent" strokeWidth={10} vectorEffect="non-scaling-stroke" />
                  </g>
                );
              })}
            </svg>
          )}
        </div>
        <div className={styles.legend}>
          <span>
            {(['hole', 'slot', 'tab'] as const)
              .map((kind) => label[kind] + ' ' + active.filter((i) => i.feature.kind === kind).length)
              .join(' · ')}
          </span>
          {!before && (
            <span className={styles.original} style={{ borderColor: token.colorWarning }}>
              {t('原始位置', 'Original')}
            </span>
          )}
          <span>{t('點選標示處可排除或加入', 'Click a highlight to exclude or include it')}</span>
        </div>
        <div className={styles.navigation}>
          {current ? (
            <>
              <div className={styles.stepper}>
                <Button
                  aria-label={t('上一個', 'Previous')}
                  icon={<LeftOutlined />}
                  onClick={() => setFocus((index + highlights.length - 1) % highlights.length)}
                />
                <span>
                  {index + 1} / {highlights.length}
                </span>
                <Button
                  aria-label={t('下一個', 'Next')}
                  icon={<RightOutlined />}
                  onClick={() => setFocus((index + 1) % highlights.length)}
                />
              </div>
              <Checkbox checked={current.selected} onChange={() => toggle(current.feature.id)}>
                {details}
              </Checkbox>
              <Button icon={<AimOutlined />} onClick={() => setZoom(!zoom)} type={zoom ? 'primary' : 'default'}>
                {zoom ? t('全圖', 'Fit all') : t('放大', 'Focus')}
              </Button>
            </>
          ) : (
            <span>
              {!valid
                ? t('請確認尺寸', 'Check dimensions')
                : t(
                    '找不到符合的榫槽，請調整原板厚或容差。',
                    'No matches. Check the original thickness and tolerance.',
                  )}
            </span>
          )}
        </div>
      </div>
      <aside className={styles.settings}>
        <div className={styles.controls}>
          <Segmented
            block
            onChange={(value) => {
              setUseSelection(value === 'selected');
              setFocus(0);
            }}
            options={[
              {
                disabled: !selection.length,
                label: t('已選物件', 'Selection') + ' (' + selection.length + ')',
                value: 'selected',
              },
              { label: t('全部', 'All') + ' (' + pieces.length + ')', value: 'all' },
            ]}
            value={useSelection ? 'selected' : 'all'}
          />
          <strong>{t('材料尺寸', 'Material dimensions')}</strong>
          <div className={styles.grid}>
            {fields(t('原板厚', 'Old thickness'), original, setOriginal, 0.001, 0.1)}
            {fields(t('新板厚', 'New thickness'), target, setTarget, 0.001, 0.1)}
            {fields(t('辨識容差 ±', 'Tolerance ±'), tolerance, setTolerance, 0, 0.01)}
            {width && fields(t('槽寬補償', 'Width offset'), fit, setFit, -(target ?? 0) + 0.001, 0.01)}
          </div>
          {valid ? (
            <small style={{ color: token.colorTextSecondary }}>
              {t('比對範圍', 'Match')} {mm(original - tolerance)} – {mm(original + tolerance)}
              {width && ' · ' + t('槽寬', 'Slot') + ' ' + mm(slot)}
            </small>
          ) : (
            <small style={{ color: token.colorError }}>
              {t(
                '尺寸須大於零，容差須小於原板厚。',
                'Use positive dimensions and a tolerance below the old thickness.',
              )}
            </small>
          )}
          <strong>{t('調整項目', 'Dimensions to change')}</strong>
          <Checkbox checked={width} onChange={(e) => setWidth(e.target.checked)}>
            {t('槽寬與矩形槽孔（置中）', 'Slot and mortise width (centered)')}
          </Checkbox>
          <Checkbox checked={depth} onChange={(e) => setDepth(e.target.checked)}>
            {t('槽深（固定外緣）', 'Slot depth (fixed outer edge)')}
          </Checkbox>
          <Checkbox checked={tab} onChange={(e) => setTab(e.target.checked)}>
            {t('凸榫高度（固定根部）', 'Tab height (fixed base)')}
          </Checkbox>
          <small style={{ color: token.colorTextSecondary }}>
            {t(
              '僅調整閉合輪廓上的直角榫槽，不會自動重新配置板件或孔位。',
              'Only square joints on closed outlines change. Check panel spacing and hole positions separately.',
            )}
            {!!skipped &&
              ' ' + t('已略過未閉合或複雜輪廓', 'Open or unsupported outlines skipped') + ' (' + skipped + ')'}
            {!!shared &&
              ' ' +
                t('共用的側邊依兩端肩線判斷，只移動一次。', 'Shared edges move once, based on their end shoulders.')}
          </small>
        </div>
        <div className={styles.actions}>
          {warning && (
            <small role="alert" style={{ color: token.colorError }}>
              {warning}
            </small>
          )}
          <Button
            block
            disabled={!trial || !valid}
            onClick={() =>
              trial &&
              target &&
              onTrial({
                length: trial.feature.depth,
                onPick: (value) => setFit(Number((value - target).toFixed(3))),
                slot,
                thickness: target,
              })
            }
          >
            {t('試切槽寬', 'Test slot fit')}
          </Button>
          <Button block disabled={!total || !!issue || !valid} onClick={() => onApply(changes)} type="primary">
            {total ? t('套用至新畫布', 'Apply to new canvas') + ' (' + total + ')' : t('尚無變更', 'No changes')}
          </Button>
        </div>
      </aside>
    </div>
  );
}
