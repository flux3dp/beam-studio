import React, { useEffect, useState } from 'react';

import { Button, Checkbox, Image, Input, Radio, Switch } from 'antd';
import classNames from 'classnames';

import { PARAMETER_LABELS, PATTERN_KEYS, REJECT_REASONS, TESTS } from './constants';
import styles from './index.module.scss';
import { useParameterTestStore } from './store';
import type { Coupon, Judgement, TestRecord } from './types';
import useRecordFile from './useRecordFile';
import { timeMismatch } from './utils/coupon';
import { edgesReached, judgementToParameters, ladderToParameters, rowRepresentatives } from './utils/judgement';

/** Shown around the coupon when a machine photo is cropped to it, mm. */
const CROP_PADDING_MM = 8;

interface Crop {
  height: number;
  width: number;
  x: number;
  y: number;
}

/** A part of an image as an image of its own (pixels), so that it can be enlarged like any other. */
const useCropped = (url: string | undefined, crop: Crop | null): string | undefined => {
  const [cropped, setCropped] = useState<string>();

  useEffect(() => {
    setCropped(undefined);

    if (!url || !crop) return undefined;

    let objectUrl: string | undefined;
    let cancelled = false;
    const image = new window.Image();

    image.onload = () => {
      const x = Math.max(0, Math.round(crop.x));
      const y = Math.max(0, Math.round(crop.y));
      const width = Math.min(image.naturalWidth - x, Math.round(crop.width + Math.min(0, crop.x)));
      const height = Math.min(image.naturalHeight - y, Math.round(crop.height + Math.min(0, crop.y)));

      // the coupon is not on this photo at all: the whole photo is shown instead
      if (cancelled || width < 20 || height < 20) return;

      const canvas = document.createElement('canvas');

      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')?.drawImage(image, x, y, width, height, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (!blob || cancelled) return;

        objectUrl = URL.createObjectURL(blob);
        setCropped(objectUrl);
      }, 'image/png');
    };
    image.src = url;

    return () => {
      cancelled = true;

      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, crop?.x, crop?.y, crop?.width, crop?.height]); // eslint-disable-line hooks/exhaustive-deps

  return cropped;
};

/** A photo of the record; clicking it opens it enlarged (zoom and drag there). `crop` is in the photo's pixels. */
const Photo = ({
  caption,
  crop = null,
  name,
  record,
  wide,
}: {
  caption: string;
  crop?: Crop | null;
  name?: null | string;
  record: TestRecord;
  wide?: boolean;
}) => {
  const url = useRecordFile(record, name);
  const cropped = useCropped(url, crop);
  const shown = (crop && cropped) || url;

  return (
    <div className={classNames({ [styles.wide]: wide })}>
      <div className={styles.photo}>
        {shown ? <Image alt={caption} src={shown} width="100%" /> : <div className={styles.empty}>沒有照片</div>}
      </div>
      <div className={styles.caption}>
        {caption}
        {shown && '（點照片放大）'}
      </div>
    </div>
  );
};

interface Props {
  coupon: Coupon;
  onDone: () => void;
  record: TestRecord;
}

const Judge = ({ coupon, onDone, record }: Props): React.JSX.Element => {
  const { invalidateCoupon, judgeCoupon } = useParameterTestStore();
  const { hint, judge, passLabels } = TESTS.find((t) => t.id === coupon.testId) ?? {};
  // a ladder is answered from its light end: the first step that shows, then the last that still differs
  const [mode, setMode] = useState<'acceptable' | 'best'>(judge === 'ladder' ? 'acceptable' : 'best');
  const [best, setBest] = useState<null | string>(coupon.judgement?.best ?? null);
  const [acceptable, setAcceptable] = useState<string[]>(coupon.judgement?.acceptable ?? []);
  const [reasons, setReasons] = useState<string[]>(coupon.judgement?.reasons ?? []);
  const [note, setNote] = useState(coupon.judgement?.note ?? '');
  const [cropPhotos, setCropPhotos] = useState(true);
  const skipped = new Set(coupon.cells.filter((c) => c.skipped).map((c) => c.id));
  /** the coupon with its padding, in a machine photo's pixels; null when the photo's place on the bed is not known */
  const cropOf = (photo: Coupon['photos']['machine'][number]): Crop | null => {
    const { area } = coupon;

    if (!cropPhotos || !area || !photo.origin || !photo.dpmm) return null;

    return {
      height: (area.heightMm + 2 * CROP_PADDING_MM) * photo.dpmm,
      width: (area.widthMm + 2 * CROP_PADDING_MM) * photo.dpmm,
      x: (area.x - CROP_PADDING_MM - photo.origin.x) * photo.dpmm,
      y: (area.y - CROP_PADDING_MM - photo.origin.y) * photo.dpmm,
    };
  };
  const canCrop = Boolean(coupon.area) && coupon.photos.machine.some((p) => p.origin && p.dpmm);
  // an axis that only describes the pattern (a line spacing) is not a parameter
  const byRow = judge === 'row';
  const keys = byRow ? [coupon.rowKey] : [coupon.colKey, coupon.rowKey].filter((key) => !PATTERN_KEYS.includes(key));
  // answered a row at a time: the answer is kept on the row's first engraved cell
  const judged = byRow ? rowRepresentatives(coupon.cells) : coupon.cells;
  const answerOf = (id: string): string => (byRow ? (judged.find((c) => /\d+$/.exec(c.id)?.[0] === /\d+$/.exec(id)?.[0])?.id ?? id) : id);
  const colValues = [...new Set(coupon.cells.map((c) => c.values[coupon.colKey]))];
  const rowValues = [...new Set(coupon.cells.map((c) => c.values[coupon.rowKey]))];
  const judgement: Judgement = { acceptable, best, note: note || undefined, reasons, unsure: false };
  const preview =
    judge === 'ladder'
      ? ladderToParameters(coupon.cells, judgement, coupon.id)
      : judge === 'pass'
        ? {}
        : judgementToParameters(judged, keys, judgement, coupon.id);
  const edges = judge && !byRow ? [] : edgesReached(judged, keys, judgement);
  // pass / fail: either answer can be sent ("不行" leaves `best` empty, which the record keeps as "to review")
  const answered = judge === 'ladder' ? Object.keys(preview).length > 0 : judge === 'pass' ? best !== null : Boolean(best);
  const shownKeys = judge === 'ladder' ? ['galvo_tone_min', 'galvo_tone_max'] : judge === 'pass' ? [] : keys;
  const unit = (key: string) => PARAMETER_LABELS[key]?.unit ?? '';
  const label = (key: string) => PARAMETER_LABELS[key]?.label ?? key;
  const onCell = (cellId: string) => {
    const id = answerOf(cellId);

    if (judge === 'ladder') {
      // one cell each: the first that shows, the last that still differs
      if (mode === 'best') setBest(id === best ? null : id);
      else setAcceptable((prev) => (prev[0] === id ? [] : [id]));
    } else if (mode === 'best') {
      setBest(id === best ? null : id);
      setAcceptable((prev) => prev.filter((c) => c !== id));
    } else if (id !== best) {
      setAcceptable((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
    }
  };
  const duration = (seconds?: number) =>
    seconds === undefined ? '—' : seconds >= 60 ? `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒` : `${seconds} 秒`;
  const time = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '—');

  return (
    <>
      <div className={styles['title-row']}>
        <div className={styles.title}>判讀　{coupon.id}</div>
        <Button onClick={onDone}>回到總覽</Button>
      </div>
      <div className={styles.columns}>
        <div className={classNames(styles.wide, styles.card)}>
          <div className={styles['title-row']}>
            <div className={styles['card-title']}>照片</div>
            {canCrop && (
              <label className={styles.inline}>
                <Switch checked={cropPhotos} onChange={setCropPhotos} size="small" />
                機器照片只顯示試片範圍
              </label>
            )}
          </div>
          <div className={styles.photos}>
            {coupon.photos.machine.map((p) => (
              <Photo caption={`機器相機・曝光 ${p.exposure}`} crop={cropOf(p)} key={p.exposure} name={p.file} record={record} />
            ))}
            <Photo caption="手機照片（金屬材料以這張判讀）" name={coupon.photos.phone} record={record} wide />
          </div>
        </div>
        <div className={styles.narrow}>
          <div className={styles.card}>
            <div className={styles['card-title']}>
              {judge === 'pass' ? (passLabels ? '這張試片通過嗎？' : '這張圖可以交付嗎？') : '點格子作答（和試片上的編號一致）'}
              {hint && <div className={styles.hint}>{hint}</div>}
            </div>
            {judge === 'pass' ? (
              <Radio.Group
                onChange={(e) => setBest(e.target.value)}
                options={[
                  { label: passLabels?.[0] ?? '可以交付', value: 'A1' },
                  { label: passLabels?.[1] ?? '不行（勾選原因；會交給負責人覆核）', value: '' },
                ]}
                value={best ?? ''}
              />
            ) : (
              <Radio.Group
                onChange={(e) => setMode(e.target.value)}
                options={
                  judge === 'ladder'
                    ? [
                        { label: '1　第一個看得出顏色的格子', value: 'acceptable' },
                        { label: '2　最後一個還分得出比前一格深的格子', value: 'best' },
                      ]
                    : byRow
                      ? [
                          { label: '1　選最好的一列（點那一列的任一格）', value: 'best' },
                          { label: '2　選還可以接受的列', value: 'acceptable' },
                        ]
                      : [
                          { label: '1　選最好的一格', value: 'best' },
                          { label: '2　選還可以接受的格子', value: 'acceptable' },
                        ]
                }
                value={mode}
              />
            )}
            <div className={styles.grid} hidden={judge === 'pass'} style={{ gridTemplateColumns: `60px repeat(${colValues.length}, minmax(0, 1fr))` }}>
              <span className={styles.axis}>
                {label(coupon.rowKey)}＼{label(coupon.colKey)}
              </span>
              {colValues.map((v, c) => (
                <span className={styles.axis} key={v}>
                  {String.fromCharCode(65 + c)}
                  <br />
                  {v} {unit(coupon.colKey)}
                </span>
              ))}
              {rowValues.map((rv, r) => (
                <React.Fragment key={rv}>
                  <span className={styles.axis}>
                    {r + 1}
                    <br />
                    {rv} {unit(coupon.rowKey)}
                  </span>
                  {colValues.map((_, c) => {
                    const id = `${String.fromCharCode(65 + c)}${r + 1}`;

                    return (
                      <button
                        className={classNames(styles.cell, {
                          [styles.acceptable]: acceptable.includes(answerOf(id)),
                          [styles.best]: best === answerOf(id),
                          [styles.off]: skipped.has(id),
                        })}
                        disabled={skipped.has(id)}
                        key={id}
                        onClick={() => onCell(id)}
                        type="button"
                      >
                        {skipped.has(id) ? '沒打' : id}
                        {/* a gray ladder's cell is its column value plus its row's: say what that comes to */}
                        {coupon.colKey === 'tone' && !skipped.has(id) && (
                          <>
                            <br />
                            {colValues[c] + rv} %
                          </>
                        )}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
            <div>{judge === 'pass' ? '不行的原因（勾選看到的）' : judge === 'ladder' ? '其他觀察（選填）' : '3　其他格子不行的原因（勾選看到的）'}</div>
            <Checkbox.Group onChange={(v) => setReasons(v as string[])} options={[...REJECT_REASONS]} value={reasons} />
            <Input onChange={(e) => setNote(e.target.value)} placeholder="備註（選填）" value={note} />
          </div>
          <div className={styles.card}>
            <div className={styles['card-title']}>換算結果與記錄</div>
            <div className={styles.kv}>
              {shownKeys.map((key) => (
                <React.Fragment key={key}>
                  <span className={styles.k}>{label(key)}</span>
                  <span>
                    {preview[key]
                      ? `${preview[key].value} ${unit(key)}${
                          preview[key].ranges
                            ? `；可接受 ${preview[key].ranges.map(([lo, hi]) => (lo === hi ? lo : `${lo}～${hi}`)).join('、')} ${unit(key)}`
                            : ''
                        }`
                      : judge === 'ladder'
                        ? '兩格都選了才有（第一格要比第二格淺）'
                        : '尚未選最好的一格'}
                  </span>
                </React.Fragment>
              ))}
              <span className={styles.k}>測試時間</span>
              <span>
                {time(coupon.startedAt)} ～ {time(coupon.finishedAt)}
              </span>
              <span className={styles.k}>工作時間</span>
              <span>
                {coupon.run?.estimatedS !== undefined || coupon.run?.actualS !== undefined
                  ? `預估 ${duration(coupon.run.estimatedS)}；實際 ${duration(coupon.run.actualS)}`
                  : '—'}
              </span>
              {coupon.run?.jobs && (
                <>
                  <span className={styles.k}>各列工時</span>
                  <span>
                    {coupon.run.jobs
                      .map((job) => `第 ${job.row} 列（${label(coupon.rowKey)} ${rowValues[job.row - 1]} ${unit(coupon.rowKey)}）實際 ${duration(job.actualS)}`)
                      .join('；')}
                  </span>
                </>
              )}
              <span className={styles.k}>對焦距離</span>
              <span>
                {coupon.focus
                  ? `中心 ${coupon.focus.centerMm.toFixed(1)}；四角 ${coupon.focus.cornersMm.map((v) => v.toFixed(1)).join('、')} mm`
                  : '—'}
              </span>
              <span className={styles.k}>工作時平台</span>
              <span>
                {coupon.run?.zAtWork !== undefined && coupon.focus
                  ? `下降 ${(coupon.focus.zAtFocus - coupon.run.zAtWork).toFixed(2)} mm（應為 ${coupon.run.expectedDropMm.toFixed(2)}）`
                  : '—'}
              </span>
            </div>
            {coupon.settings && (
              <details>
                <summary>這張試片使用的設定（{Object.keys(coupon.settings.dev).length} 項開發設定）</summary>
                <div className={styles.hint}>
                  圖層共用：
                  {Object.entries(coupon.settings.layer)
                    .map(([key, v]) => `${label(key)} ${v} ${unit(key)}`)
                    .join('、') || '無'}
                  <br />
                  開發設定（＊＝實際送出，其餘為匯出程式預設；試片兩軸變動的項目以各格的值為準）：
                  <br />
                  {Object.entries(coupon.settings.dev)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([key, v]) => `${coupon.settings!.sent.includes(key) ? '＊' : ''}${key} = ${JSON.stringify(v)}`)
                    .join('；')}
                </div>
              </details>
            )}
            {timeMismatch(coupon.run?.estimatedS, coupon.run?.actualS) && (
              <div className={classNames(styles.card, styles.warn)}>
                預估時間不符：預估 {duration(coupon.run?.estimatedS)}，實際 {duration(coupon.run?.actualS)}（差超過 10 % 且超過 30 秒）
              </div>
            )}
            {edges.length > 0 && (
              <div className={classNames(styles.card, styles.warn)}>
                選到試片邊緣的格子（{edges.map((e) => `${label(e.key)}${e.direction === 'higher' ? '往上' : '往下'}`).join('、')}），真正的界限可能在試片之外
              </div>
            )}
          </div>
          <div className={styles.buttons}>
            <Button
              disabled={!answered}
              onClick={() => {
                judgeCoupon(coupon.id, judgement);
                onDone();
              }}
              type="primary"
            >
              送出
            </Button>
            <Button
              onClick={() => {
                judgeCoupon(coupon.id, { ...judgement, unsure: true });
                onDone();
              }}
            >
              分不出來（交給負責人覆核）
            </Button>
            <Button
              danger
              onClick={() => {
                invalidateCoupon(coupon.id, note || '判讀時標記為無效');
                onDone();
              }}
            >
              這張無效，重打
            </Button>
          </div>
          <div className={styles.hint}>沒有點選的格子就是不可接受，不會自動補上。最好與可接受之間夾著沒選的格子時，範圍會分段保留。</div>
        </div>
      </div>
    </>
  );
};

export default Judge;
