import { Fragment, useEffect, useRef, useState } from 'react';

import { CheckCircleFilled } from '@ant-design/icons';
import { Alert, Button, InputNumber, Segmented } from 'antd';

import controls from '../Controls.module.scss';
import styles from '../PcbPrototype.module.scss';
import type { Bounds, Hole, Point } from '../types';

import { csvLimit, withMeasurements } from './csv';
import type { Alignment, errors } from './registration';
import { centerShift, clearMeasurements, mirror, solveRegistration } from './registration';

interface AlignmentPanelProps {
  alignment: Alignment;
  bounds: Bounds;
  holes: Hole[];
  onChange: (alignment: Alignment) => void;
  zh: boolean;
}

const translations: Record<keyof typeof errors, string> = {
  axis: '量測點順序與翻面後的板子不符。',
  invalid: '請確認對位座標和容差。',
  line: '請選取三個相異且不共線的點。',
  missing: '翻面後請輸入三個實測點。',
  references: '請選擇三個 CAD 基準點。',
  tolerance: '最大對位誤差超出容差。',
};

// Pick a long baseline and a third point far from the line. These are only
// proposed CAD references. Never treat drill positions as fixture readings.
function drillCenters(holes: Hole[], bounds: Bounds): Point[] | undefined {
  const candidates = holes.filter((hole) => !hole.end);

  if (candidates.length < 3) return;

  const best = (score: (p: Point) => number) => candidates.reduce((p, q) => (score(p) > score(q) ? p : q));
  const a = best(({ x, y }) => Math.hypot(x - bounds.x - bounds.width / 2, y - bounds.y - bounds.height / 2));
  const b = best(({ x, y }) => Math.hypot(x - a.x, y - a.y));
  const area = ({ x, y }: Point) => Math.abs((x - a.x) * (b.y - a.y) - (y - a.y) * (b.x - a.x));
  const c = best(area);

  if (area(c)) return [a, b, c].map(({ x, y }) => ({ x, y }));
}

const frame = ({ height, width, x, y }: Bounds) => [
  { x, y },
  { x: x + width, y },
  { x, y: y + height },
];

export function AlignmentPanel({ alignment: a, bounds, holes, onChange, zh }: AlignmentPanelProps) {
  const t = (en: string, tw: string) => (zh ? tw : en);
  const fit = solveRegistration(a, bounds);
  const centers = drillCenters(holes, bounds);
  const blank = a.references.every(({ x, y }) => x === null && y === null);
  const status = zh && fit.reason ? translations[fit.reason] : fit.error;
  const measured = t('Measured', '實測');
  const maxError = t('Max error', '最大誤差');
  const nominal = t(
    'Design only. No physical registration or camera readings.',
    '僅供設計檢視，未進行實體對位或相機量測。',
  );

  const canImport = solveRegistration(clearMeasurements(a), bounds).reason === 'missing';
  const input = useRef<HTMLInputElement>(null);
  const reader = useRef<FileReader | null>(null);
  const [failed, setFailed] = useState(false);
  const csvLabel = t('Import measured CSV', '匯入實測 CSV');

  useEffect(() => {
    setFailed(false);

    // An import for a previous set of references must never overwrite newer edits.
    return () => reader.current?.abort();
  }, [a]);

  function readMeasurements(file: File) {
    reader.current?.abort();

    if (file.size > csvLimit) {
      setFailed(true);

      return;
    }

    const source = new FileReader();

    reader.current = source;
    source.onerror = () => setFailed(true);
    source.onload = () => {
      const updated = withMeasurements(a, String(source.result));

      setFailed(!updated);

      if (updated) onChange(updated);
    };
    source.readAsText(file);
  }

  function fields(group: 'measured' | 'references') {
    const prefix = group === 'references' ? 'CAD' : measured;

    return (
      <div className={controls.coordinates}>
        <span />
        <small>X (mm)</small>
        <small>Y (mm)</small>
        {a[group].map((point, index) => (
          <Fragment key={index}>
            <span>F{index + 1}</span>
            {(['x', 'y'] as const).map((axis) => (
              <InputNumber
                aria-label={`F${index + 1} ${prefix} ${axis.toUpperCase()}`}
                key={axis}
                max={100000}
                min={-100000}
                onChange={(value) => {
                  const base = group === 'references' ? clearMeasurements(a) : a;

                  onChange({
                    ...base,
                    [group]: a[group].map((p, i) => (i === index ? { ...p, [axis]: value } : p)),
                    nominal: false,
                  });
                }}
                step={0.01}
                value={point[axis]}
              />
            ))}
          </Fragment>
        ))}
      </div>
    );
  }

  const hasReadings = a.measured.some(({ x, y }) => x !== null || y !== null);
  const shift = centerShift(fit, bounds);
  const flipLabel = t('Flip about the board center', '沿板框中心翻面');

  return (
    <>
      <div className={styles.group}>
        <h3>{flipLabel}</h3>
        <Segmented
          aria-label={flipLabel}
          block
          onChange={(axis: Alignment['axis']) => onChange({ ...clearMeasurements(a), axis })}
          options={[
            { label: t('Left / right', '左右翻'), value: 'x' },
            { label: t('Top / bottom', '上下翻'), value: 'y' },
          ]}
          value={a.axis}
        />
        <Button
          onClick={() =>
            onChange({
              ...clearMeasurements(a),
              nominal: true,
              references: blank ? (centers ?? frame(bounds)) : a.references,
            })
          }
        >
          {t('Assume ideal flip (drawings only)', '假設精確翻面（僅限圖稿）')}
        </Button>
        {hasReadings && (
          <small>
            {t(
              'An ideal flip or a change to the axis or CAD points clears readings.',
              '假設精確翻面、更改翻面方向或 CAD 基準點都會清除實測值。',
            )}
          </small>
        )}
        {blank && (
          <small>
            {centers
              ? t('An ideal flip uses drill centers as references.', '假設精確翻面時，以孔中心作為基準。')
              : t('An ideal flip uses the frame corners as references.', '假設精確翻面時，以板框角點作為基準。')}
          </small>
        )}
      </div>
      <div aria-live="polite" className={styles.group}>
        {status || a.nominal ? (
          <Alert message={status || nominal} showIcon type={status ? 'warning' : 'info'} />
        ) : (
          <span className={styles.valid}>
            <CheckCircleFilled />
            {t('Three points within tolerance', '三點誤差均在容差內')}
          </span>
        )}
        {fit.distances.length > 0 && (
          <div className={controls.readout}>
            <div className={controls.header}>
              <b>
                {maxError} {fit.residual.toFixed(4)} mm
              </b>
              <span>
                {t('Rotation', '旋轉')} {(Math.abs(fit.angle) < 0.0005 ? 0 : fit.angle).toFixed(3)}°
              </span>
            </div>
            <small>
              {t('Center shift', '中心偏移')} ΔX {shift.x.toFixed(4)} · ΔY {shift.y.toFixed(4)} mm
            </small>
          </div>
        )}
      </div>
      <div className={styles.card}>
        <div className={controls.header}>
          <h3>{t('CAD references', 'CAD 基準點')}</h3>
          {centers && (
            <Button onClick={() => onChange({ ...clearMeasurements(a), references: centers })} size="small" type="link">
              {t('Use drill centers', '使用孔中心')}
            </Button>
          )}
        </div>
        {fields('references')}
      </div>
      <div className={styles.card}>
        <div className={controls.header}>
          <h3>{t('After the flip', '翻面後實測')}</h3>
          <input
            accept=".csv,text/csv"
            aria-label={csvLabel}
            hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];

              event.currentTarget.value = '';

              if (file) readMeasurements(file);
            }}
            ref={input}
            type="file"
          />
          <Button disabled={!canImport} onClick={() => input.current?.click()} size="small" type="link">
            {csvLabel}
          </Button>
        </div>
        {failed && (
          <Alert
            message={t(
              'Readings unchanged. Use a CSV up to 4 KiB with three unique IDs and decimal coordinates.',
              '讀值未變更。請使用 4 KiB 以內的 CSV，包含三個不重複的編號和十進位座標。',
            )}
            showIcon
            type="error"
          />
        )}
        <small>
          {canImport
            ? t('Measure the same points in the fixture, with Y up.', '在治具中量測相同的三點，Y 軸向上。')
            : t(
                'Set three spread-out CAD points before importing readings.',
                '請先設定三個分散的 CAD 基準點，再匯入實測值。',
              )}
        </small>
        {fields('measured')}
        <div className={controls.header}>
          <details className={controls.more}>
            <summary>{t('CSV format', 'CSV 格式')}</summary>
            <p>
              {t(
                'One row each for F1, F2, F3 in the CAD frame (mm, Y up). Optional header id,x_mm,y_mm.',
                'F1、F2、F3 各一列，使用 CAD 座標系（mm，Y 軸向上）。可加標題列 id,x_mm,y_mm。',
              )}
            </p>
          </details>
          <Button
            disabled={!hasReadings && !a.nominal}
            onClick={() => onChange(clearMeasurements(a))}
            size="small"
            type="link"
          >
            {t('Clear readings', '清除讀值')}
          </Button>
        </div>
      </div>
      <label className={[controls.setting, controls.numeric].join(' ')}>
        {t('Planning tolerance (mm)', '規劃容差 (mm)')}
        <InputNumber
          aria-label={t('Planning tolerance (mm)', '規劃容差 (mm)')}
          max={100000}
          min={0.000001}
          onChange={(value) => {
            if (value !== null) onChange({ ...a, tolerance: value });
          }}
          step={0.01}
          value={a.tolerance}
        />
      </label>
      {a.references.some(({ x, y }) => x !== null && y !== null) && (
        <div className={styles.card}>
          <h3>{t('Expected after flip (mm)', '翻面後預期座標 (mm)')}</h3>
          <div className={controls.readout}>
            {a.references.map(({ x, y }, i) => {
              const expected = x !== null && y !== null ? mirror({ x, y }, a.axis, bounds) : undefined;
              const error = fit.distances[i];

              return (
                <div className={controls.header} key={i}>
                  <span>
                    F{i + 1} · {expected ? `${expected.x.toFixed(3)}, ${expected.y.toFixed(3)}` : '—'}
                  </span>
                  {error !== undefined && (
                    <span className={error > a.tolerance ? styles.status : undefined}>
                      {t('Residual', '誤差')} {error.toFixed(4)} mm
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
