import React, { useMemo, useRef, useState } from 'react';

import { Alert, Button, Checkbox, InputNumber, Segmented, Select } from 'antd';

import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { renameCanvas } from '@core/app/svgedit/canvases/canvasManager';
import { getData, isPromarkUV } from '@core/helpers/layer/layer-config-helper';

import { clipArtwork, coupons, round, stops } from './coupon';
import type { Part, Region } from './coupon';
import { designCopy, generate, textCopy } from './output';
import type { Row } from './output';
import { sampleLimits } from './sampleLimits';
import type { Scene, Source } from './scene';
import { watchCanvas } from './scene';
import type { JointTrial } from './types';
import styles from './Workshop.module.scss';

export interface SampleRequest {
  region?: Region & { id: string };
  trial?: JointTrial;
}
interface Props {
  busy: boolean;
  onContinue: () => void;
  onFinish: () => void;
  onReset: () => void;
  onReturn: () => boolean;
  onRun: (fn: () => null | string, after?: (id: string) => void) => Promise<void>;
  pending: boolean;
  ready: boolean;
  request?: SampleRequest;
  scene: Scene;
  zh: boolean;
}

function artwork(part: Part, i: number) {
  if (part.text) {
    return (
      <g
        key={i}
        ref={(node) => {
          if (node) node.replaceChildren(textCopy(part, 1));
        }}
      />
    );
  }

  return (
    <path
      d={part.d}
      fill={part.fill ? 'currentColor' : 'none'}
      fillRule={part.rule === 'evenodd' ? 'evenodd' : 'nonzero'}
      key={i}
      stroke={part.fill ? 'none' : 'currentColor'}
      strokeWidth="1.25"
      vectorEffect="non-scaling-stroke"
    />
  );
}
function firstRect(s: Source, bed: Scene['bed']) {
  const width = Math.min(bed.width, Math.max(10, s.textMatrix ? s.width + 4 : Math.min(36, s.width + 4)));
  const height = Math.min(bed.height, Math.max(10, s.textMatrix ? s.height + 4 : Math.min(26, s.height + 4)));

  return {
    height: round(height),
    width: round(width),
    x: round(Math.max(0, Math.min(bed.width - width, s.x - 2))),
    y: round(Math.max(0, Math.min(bed.height - height, s.y - 2))),
  };
}
export default function Sample({
  busy,
  onContinue,
  onFinish,
  onReset,
  onReturn,
  onRun,
  pending,
  ready,
  request,
  scene,
  zh,
}: Props) {
  const t = (tw: string, en: string) => (zh ? tw : en);
  const { bed, sources } = scene;
  const trial = request?.trial;
  const [source, setSource] = useState(
    () =>
      sources.find((s) => s.id === request?.region?.id) ??
      sources.find((s) => s.selected) ??
      sources.find((s) => s.group === scene.active) ??
      sources[0],
  );
  const group = source.group;
  const [region, setRegion] = useState<Region>(() => request?.region ?? firstRect(source, bed));
  const [axis, setAxis] = useState<'power' | 'speed'>('power');
  const center = trial?.slot ?? getData(group, axis) ?? 0;
  const [middle, setMiddle] = useState(center);
  const [step, setStep] = useState(trial?.slot ? 0.1 : 2);
  const [count, setCount] = useState(3);
  const [stock, setStock] = useState({ height: bed.height, width: bed.width });
  const [show, setShow] = useState(Boolean(trial));
  const [picked, pick] = useState(-1);
  const [confirm, setConfirm] = useState(false);
  const [reverse, setReverse] = useState(false);
  const couponId = useRef('');
  const watch = useRef<() => boolean>(() => false);
  const drag = useRef<null | { dx: number; dy: number }>(null);
  const members = useMemo(() => sources.filter((s) => s.group === group), [group, sources]);
  const clipped = useMemo(() => {
    if (trial) return { partialText: false, parts: [] };

    try {
      return clipArtwork(members, region);
    } catch {
      return null;
    }
  }, [members, region, trial]);
  const values = stops(count, middle, step);
  const { cells, edges, height, width } = coupons(values, clipped?.parts ?? [], region, trial);
  const sameOp = members.every((s) => s.fill === source.fill);
  const within =
    region.x >= 0 &&
    region.y >= 0 &&
    region.width > 0 &&
    region.height > 0 &&
    region.width + region.x <= bed.width + 0.001 &&
    region.height + region.y <= bed.height + 0.001;
  const unit = trial ? 'mm' : axis === 'power' ? '%' : 'mm/s';
  const curved = useCurveEngravingStore((state) => state.hasData);
  const limits = sampleLimits(scene.workarea, Number(getData(group, 'module')), isPromarkUV(), curved);
  const { max, min } = trial ? { max: 50, min: 0.001 } : limits[axis];
  const valueOk = step > 0 && values.every((v) => Number.isFinite(v) && v >= min && v <= max);
  const minPower = Number(getData(group, 'minPower') ?? 0);
  const conflicts = !trial && axis === 'power' && values.some((v) => v <= minPower);
  const fits = width <= stock.width && height <= stock.height;
  const issue = !valueOk
    ? t('請調整中心值或間隔，試片範圍須在 ', 'Adjust the center or step to stay within ') + min + '–' + max + ' ' + unit
    : conflicts
      ? t('試片功率須高於圖層的最低功率 ', 'Sample power must exceed the layer minimum of ') + minPower + '%'
      : !fits
        ? t('餘料放不下，請縮小取樣區或減少組數。', 'Reduce the region or count to fit the stock.')
        : trial
          ? ''
          : !within
            ? t('取樣框超出工作範圍。', 'Crop exceeds the work area.')
            : !clipped
              ? t('無法擷取此路徑。', 'Could not clip this drawing.')
              : clipped.partialText
                ? t('請完整框住文字或先轉成路徑。', 'Include the whole text or convert it to paths.')
                : !clipped.parts.length
                  ? t('請移動取樣框，框住要試做的細節。', 'Move the crop over the artwork.')
                  : '';
  const changed = pending && (!ready || !watch.current());
  const writable = !scene.blocked.has(group) && sameOp && !getData(group, 'kerf');
  const rows: Row[] = trial
    ? [{ name: t('試插 • 確認加工參數', 'Fit • Review settings'), parts: [...cells.flatMap((c) => c.parts), ...edges] }]
    : cells.map((c) => ({
        config: group,
        name: c.label + ' · ' + c.value + ' ' + unit,
        parts: c.parts,
        setting: { axis, value: c.value },
      }));
  const run = () =>
    void onRun(
      () => generate(scene, trial ? t('榫槽試片', 'Fit test') : t('局部試片', 'Artwork test'), rows),
      (id) => {
        couponId.current = id;
        watch.current = watchCanvas(id, Boolean(trial));
        pick(-1);
        setConfirm(false);
        setReverse(false);
        setShow(true);
      },
    );
  const select = (i: number) => {
    pick(i);
    setConfirm(false);
  };
  const update = (x: number, y: number) =>
    setRegion((old) => ({
      ...old,
      x: round(Math.max(0, Math.min(x, bed.width - old.width))),
      y: round(Math.max(0, Math.min(y, bed.height - old.height))),
    }));
  const field = (label: string, value: number, set: (v: number) => void, max: number, min = 0, step = 1) => (
    <label className={styles.cell}>
      {label}
      <InputNumber
        aria-label={label}
        formatter={(v, { input, userTyping }) => (userTyping ? input : v == null ? '' : String(round(Number(v))))}
        max={max}
        min={min}
        onChange={(v) => {
          if (v !== null && Number.isFinite(v)) set(v);
        }}
        precision={3}
        step={step}
        style={{ width: '100%' }}
        value={value}
      />
    </label>
  );
  // Keep the coordinate transform stable throughout the drag, including at the top edge.
  const x = Math.min(...members.map((s) => s.x)) - region.width / 2,
    y = Math.min(...members.map((s) => s.y)) - region.height / 2;
  const w = Math.max(...members.map((s) => s.x + s.width)) - x + region.width / 2,
    h = Math.max(...members.map((s) => s.y + s.height)) - y + region.height / 2;
  const viewBox = [x - 4, y - 4, w + 8, h + 8].join(' ');
  const order = reverse ? [...cells].reverse() : cells;
  const [nameTaken, setNameTaken] = useState(false);
  const saveResult = () => {
    if (!result || !watch.current()) return;

    const name = t('試片記錄', 'Test record') + ' ' + result.label + ' · ' + result.value + ' ' + unit;
    const status = renameCanvas(couponId.current, name);

    if (status === 'taken') {
      setNameTaken(true);

      return;
    }

    if (status === 'ok' || status === 'unchanged') onFinish();
  };
  const result = cells[picked];
  const label = trial ? t('槽寬', 'Slot') : axis === 'power' ? t('功率', 'Power') : t('速度', 'Speed');
  const apply = () => {
    if (!result || !watch.current() || !scene.current()) return;

    if (trial) {
      if (onReturn()) trial.onPick(result.value, result.label);
    } else if (writable) {
      void onRun(() => (watch.current() ? designCopy(scene, {}, { axis, group, value: result.value }) : null));
    }
  };

  return (
    <div className={styles.samples}>
      <section className={styles.visual}>
        <div className={styles.line}>
          <strong>{show ? t('試片排版', 'Test layout') : source.layer}</strong>
          {!pending && !trial && (
            <Segmented
              onChange={(v) => setShow(v === 'sheet')}
              options={[
                { label: t('原稿', 'Source'), value: 'source' },
                { label: t('排版', 'Layout'), value: 'sheet' },
              ]}
              value={show ? 'sheet' : 'source'}
            />
          )}
        </div>
        {show ? (
          <svg aria-label={t('試片實際尺寸', 'Actual test size')} viewBox={[-3, -3, width + 6, height + 6].join(' ')}>
            <g transform={reverse ? 'rotate(180 ' + width / 2 + ' ' + height / 2 + ')' : undefined}>
              {edges.map(artwork)}
              {cells.map((c, i) => (
                <g key={i} style={{ color: picked === i ? 'var(--craft-accent)' : 'inherit' }}>
                  {c.parts.map(artwork)}
                </g>
              ))}
              {pending &&
                cells.map((c, i) => (
                  <rect
                    aria-label={t('選擇試片 ', 'Choose sample ') + c.label}
                    aria-pressed={picked === i}
                    fill="var(--craft-accent)"
                    fillOpacity={picked === i ? 0.15 : 0}
                    height={trial ? height - trial.thickness - 17 : height}
                    key={c.label}
                    onClick={() => select(i)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        select(i);
                      }
                    }}
                    role="button"
                    stroke={picked === i ? 'var(--craft-accent)' : 'none'}
                    strokeWidth={1.5}
                    style={{ cursor: 'pointer' }}
                    tabIndex={0}
                    vectorEffect="non-scaling-stroke"
                    width={width / count}
                    x={(i * width) / count}
                    y={0}
                  />
                ))}
            </g>
          </svg>
        ) : (
          <svg
            aria-label={t('拖曳藍框', 'Drag to sample')}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerDown={(e) => {
              const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
              const inside =
                p.x >= region.x && p.x <= region.x + region.width && p.y >= region.y && p.y <= region.y + region.height;
              const dx = inside ? p.x - region.x : region.width / 2,
                dy = inside ? p.y - region.y : region.height / 2;

              drag.current = { dx, dy };
              e.currentTarget.setPointerCapture(e.pointerId);
              update(p.x - dx, p.y - dy);
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;

              const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());

              update(p.x - drag.current.dx, p.y - drag.current.dy);
            }}
            style={{ cursor: 'move' }}
            viewBox={viewBox}
          >
            {members.map((s, i) => artwork({ d: s.d, fill: s.fill, text: s.textMatrix ? s : undefined }, i))}
            <rect
              fill="var(--craft-accent)"
              fillOpacity=".12"
              height={region.height}
              stroke="var(--craft-accent)"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
              width={region.width}
              x={region.x}
              y={region.y}
            />
          </svg>
        )}
        {show && (
          <div className={styles.line}>
            {order.map((c) => (
              <span key={c.label}>
                {c.label} · {c.value} {unit}
              </span>
            ))}
          </div>
        )}
        <div className={styles.bar}>
          <span>
            {show
              ? reverse
                ? t('旋轉 180°，右起為 A', 'Rotated 180°, A on the right')
                : trial
                  ? t('缺角朝左上，左起為 A', 'Notch top left, A on the left')
                  : t('由左至右，左起為 A', 'A starts on the left')
              : t('拖曳取樣框，保留原稿尺寸', 'Drag the crop. Original scale is preserved.')}
          </span>
          <span>{show ? width + ' × ' + height : region.width + ' × ' + region.height} mm</span>
        </div>
      </section>
      <div className={styles.fields}>
        {pending ? (
          <>
            <section>
              <strong>{t('哪一格最合適？', 'Which worked best?')}</strong>
              <p>{t('試做後依實物方向選格。', 'After testing, match the orientation of the piece.')}</p>
              <Checkbox
                checked={reverse}
                onChange={(e) => {
                  setReverse(e.target.checked);
                  select(-1);
                }}
              >
                {t('實物已旋轉 180°', 'Piece rotated 180°')}
              </Checkbox>
              {order.map((c) => (
                <Button
                  key={c.label}
                  onClick={() => select(cells.indexOf(c))}
                  type={result === c ? 'primary' : 'default'}
                >
                  {c.label}
                  {'　'}
                  {label} {c.value} {unit}
                </Button>
              ))}
              {changed ? (
                <Alert
                  message={t('原稿或試片已變更，無法回用。', 'The original or test changed. Reuse is blocked.')}
                  type="warning"
                />
              ) : !trial && !writable ? (
                <Alert
                  message={t(
                    '混合工序、補償或特殊物件，請只作記錄。',
                    'Mixed operations, kerf or unsupported elements. Record only.',
                  )}
                  type="warning"
                />
              ) : (
                result && (
                  <>
                    <p>
                      {trial
                        ? t('僅回填草稿槽寬，不改變板厚。', 'Only the draft slot width will change.')
                        : source.layer + ' · ' + label + ' ' + center + ' → ' + result.value + ' ' + unit}
                    </p>
                    <Checkbox checked={confirm} onChange={(e) => setConfirm(e.target.checked)}>
                      {t('已核對實物與方向', 'I checked the piece and orientation')}
                    </Checkbox>
                  </>
                )
              )}
              <Button
                disabled={!ready}
                onClick={() => {
                  select(-1);
                  setReverse(false);
                  onReset();
                }}
              >
                {t('都不合適，重新安排', 'None fit, retry')}
              </Button>
              <Button onClick={onContinue} type="link">
                {t('返回試片畫布', 'View test canvas')}
              </Button>
            </section>
            <Button
              disabled={changed || !confirm || !result || busy || (!trial && !writable)}
              onClick={apply}
              type="primary"
            >
              {trial ? t('回填槽寬', 'Return slot width') : t('套用到圖層副本', 'Apply to layer copy')}
            </Button>
            {nameTaken && <small>{t('已有同名試片記錄，請先重新命名。', 'Rename the previous record first.')}</small>}
            <Button disabled={!result || changed} onClick={saveResult}>
              {t('僅另存試片記錄', 'Keep test record only')}
            </Button>
          </>
        ) : (
          <>
            <section>
              {trial ? (
                <>
                  <strong>{t('試插一組榫槽', 'Fit a tab and slot')}</strong>
                  <p>
                    {t('板厚', 'Thickness')} {trial.thickness} mm{'　'}
                    {t('榫長', 'Span')} {round(trial.length)} mm
                  </p>
                  <small>
                    {t(
                      '產生一片帶榫的量規和一排槽孔。加工前請設定試切圖層參數。',
                      'Creates a matching gauge and slots. Set the layer parameters before testing.',
                    )}
                  </small>
                </>
              ) : (
                <>
                  {scene.omitted.length > 0 && (
                    <small>
                      {t('圖層過於複雜，已略過 ', 'Layers too large to sample · ') + scene.omitted.join(', ')}
                    </small>
                  )}
                  <strong>{t('選擇圖層與局部', 'Layer and feature')}</strong>
                  <Select
                    aria-label={t('取樣物件', 'Sample object')}
                    onChange={(id) => {
                      const s = sources.find((it) => it.id === id)!;

                      setSource(s);
                      setRegion(firstRect(s, bed));
                      setMiddle(getData(s.group, axis) ?? 0);
                      setShow(false);
                    }}
                    options={sources.map((s, i) => ({
                      label:
                        s.layer +
                        ' · ' +
                        (s.textMatrix ? s.element.textContent?.slice(0, 22) : '#' + (i + 1)) +
                        ' · ' +
                        round(s.width) +
                        ' mm',
                      value: s.id,
                    }))}
                    value={source.id}
                  />
                  <div className={styles.grid}>
                    {(['x', 'y', 'width', 'height'] as const).map((key, i) => (
                      <div key={key}>
                        {field(
                          ['X · mm', 'Y · mm', t('寬', 'Width') + ' · mm', t('高', 'Height') + ' · mm'][i],
                          region[key],
                          (v) => {
                            setRegion({ ...region, [key]: v });
                            setShow(false);
                          },
                          i % 2 ? bed.height : bed.width,
                          i < 2 ? 0 : 1,
                          0.5,
                        )}
                      </div>
                    ))}
                  </div>
                  <Segmented
                    block
                    onChange={(v) => {
                      setAxis(v as 'power' | 'speed');
                      setMiddle(getData(group, v as 'power' | 'speed') ?? 0);
                    }}
                    options={[
                      { label: t('功率', 'Power'), value: 'power' },
                      { label: t('速度', 'Speed'), value: 'speed' },
                    ]}
                    value={axis}
                  />
                </>
              )}
              <div className={styles.grid}>
                {field(label + ' · ' + unit, middle, setMiddle, max, min, trial ? 0.05 : 1)}
                {field(t('間隔', 'Step') + ' · ' + unit, step, setStep, trial ? 5 : max, 0.01, trial ? 0.05 : 1)}
              </div>
              <div className={styles.line}>
                <span>{t('試片數量', 'Samples')}</span>
                <Segmented onChange={(v) => setCount(Number(v))} options={[3, 5]} value={count} />
              </div>
              <div className={styles.grid}>
                {field(
                  t('餘料寬', 'Stock W') + ' · mm',
                  stock.width,
                  (v) => setStock({ ...stock, width: v }),
                  bed.width,
                  1,
                )}
                {field(
                  t('餘料高', 'Stock H') + ' · mm',
                  stock.height,
                  (v) => setStock({ ...stock, height: v }),
                  bed.height,
                  1,
                )}
              </div>
              {issue ? (
                <Alert message={issue} type="warning" />
              ) : (
                <small>
                  {t(
                    '另建畫布，試做後點「比對局部試片」。',
                    'A separate canvas opens. Choose Compare test pieces after testing.',
                  )}
                </small>
              )}
            </section>
            <Button disabled={busy || Boolean(issue)} onClick={() => (show ? run() : setShow(true))} type="primary">
              {show ? t('建立試片畫布', 'Create test canvas') : t('檢視試片排版', 'Review layout')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
