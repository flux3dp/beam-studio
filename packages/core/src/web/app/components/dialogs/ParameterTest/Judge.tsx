import React, { useState } from 'react';

import { Button, Checkbox, Input, Radio, Tag } from 'antd';
import classNames from 'classnames';

import { PARAMETER_LABELS, REJECT_REASONS } from './constants';
import styles from './index.module.scss';
import { useParameterTestStore } from './store';
import type { Coupon, Judgement, TestRecord } from './types';
import useRecordFile from './useRecordFile';
import { edgesReached, judgementToParameters } from './utils/judgement';

const Photo = ({ caption, name, record, wide }: { caption: string; name?: null | string; record: TestRecord; wide?: boolean }) => {
  const url = useRecordFile(record, name);

  return (
    <div className={classNames({ [styles.wide]: wide })}>
      <div className={styles.photo}>{url ? <img alt={caption} src={url} /> : <div className={styles.empty}>沒有照片</div>}</div>
      <div className={styles.caption}>{caption}</div>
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
  const [mode, setMode] = useState<'acceptable' | 'best'>('best');
  const [best, setBest] = useState<null | string>(coupon.judgement?.best ?? null);
  const [acceptable, setAcceptable] = useState<string[]>(coupon.judgement?.acceptable ?? []);
  const [reasons, setReasons] = useState<string[]>(coupon.judgement?.reasons ?? []);
  const [note, setNote] = useState(coupon.judgement?.note ?? '');
  const keys = [coupon.colKey, coupon.rowKey];
  const colValues = [...new Set(coupon.cells.map((c) => c.values[coupon.colKey]))];
  const rowValues = [...new Set(coupon.cells.map((c) => c.values[coupon.rowKey]))];
  const judgement: Judgement = { acceptable, best, note: note || undefined, reasons, unsure: false };
  const preview = judgementToParameters(coupon.cells, keys, judgement, coupon.id);
  const edges = edgesReached(coupon.cells, keys, judgement);
  const unit = (key: string) => PARAMETER_LABELS[key]?.unit ?? '';
  const label = (key: string) => PARAMETER_LABELS[key]?.label ?? key;
  const onCell = (id: string) => {
    if (mode === 'best') {
      setBest(id === best ? null : id);
      setAcceptable((prev) => prev.filter((c) => c !== id));
    } else if (id !== best) {
      setAcceptable((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
    }
  };
  const time = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '—');

  return (
    <>
      <div className={styles['title-row']}>
        <div className={styles.title}>判讀　{coupon.id}</div>
        <Button onClick={onDone}>回到總覽</Button>
      </div>
      <div className={styles.columns}>
        <div className={classNames(styles.wide, styles.card)}>
          <div className={styles['card-title']}>照片</div>
          <div className={styles.photos}>
            {coupon.photos.machine.map((p) => (
              <Photo caption={`機器相機・曝光 ${p.exposure}`} key={p.exposure} name={p.file} record={record} />
            ))}
            <Photo caption="手機照片（金屬材料以這張判讀）" name={coupon.photos.phone} record={record} wide />
          </div>
        </div>
        <div className={styles.narrow}>
          <div className={styles.card}>
            <div className={styles['card-title']}>點格子作答（和試片上的編號一致）</div>
            <Radio.Group
              onChange={(e) => setMode(e.target.value)}
              options={[
                { label: '1　選最好的一格', value: 'best' },
                { label: '2　選還可以接受的格子', value: 'acceptable' },
              ]}
              value={mode}
            />
            <div className={styles.grid} style={{ gridTemplateColumns: `60px repeat(${colValues.length}, minmax(0, 1fr))` }}>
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
                        className={classNames(styles.cell, { [styles.acceptable]: acceptable.includes(id), [styles.best]: best === id })}
                        key={id}
                        onClick={() => onCell(id)}
                        type="button"
                      >
                        {id}
                      </button>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
            <div>3　其他格子不行的原因（勾選看到的）</div>
            <Checkbox.Group onChange={(v) => setReasons(v as string[])} options={[...REJECT_REASONS]} value={reasons} />
            <Input onChange={(e) => setNote(e.target.value)} placeholder="備註（選填）" value={note} />
          </div>
          <div className={styles.card}>
            <div className={styles['card-title']}>換算結果與記錄</div>
            <div className={styles.kv}>
              {keys.map((key) => (
                <React.Fragment key={key}>
                  <span className={styles.k}>{label(key)}</span>
                  <span>
                    {preview[key]
                      ? `${preview[key].value} ${unit(key)}；可接受 ${preview[key].ranges!.map(([lo, hi]) => (lo === hi ? lo : `${lo}～${hi}`)).join('、')} ${unit(key)}`
                      : '尚未選最好的一格'}
                  </span>
                </React.Fragment>
              ))}
              <span className={styles.k}>測試時間</span>
              <span>
                {time(coupon.startedAt)} ～ {time(coupon.finishedAt)}
              </span>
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
            {edges.length > 0 && (
              <Tag color="orange">
                選到試片邊緣的格子（{edges.map((e) => `${label(e.key)}${e.direction === 'higher' ? '往上' : '往下'}`).join('、')}），真正的界限可能在試片之外
              </Tag>
            )}
          </div>
          <div className={styles.buttons}>
            <Button
              disabled={!best}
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
