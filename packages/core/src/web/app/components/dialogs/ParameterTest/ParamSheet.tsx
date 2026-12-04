import React, { useState } from 'react';

import { Button, Tag } from 'antd';

import { PARAMETER_LABELS } from './constants';
import { applyRecordDevSettings, saveRecordPresets } from './exportPresets';
import styles from './index.module.scss';
import type { TestRecord } from './types';
import { testsOf, testStatus } from './utils/status';

interface Props {
  onBack: () => void;
  onOpenCoupon: (couponId: string) => void;
  record: TestRecord;
}

const ParamSheet = ({ onBack, onOpenCoupon, record }: Props): React.JSX.Element => {
  const rows = testsOf(record).flatMap((test) => test.outputs.map((key) => ({ key, status: testStatus(record, test.id), test })));
  const counts = { invalid: 0, review: 0 };
  const [saved, setSaved] = useState<null | string[]>(null);
  const [applied, setApplied] = useState<null | string[]>(null);

  testsOf(record).forEach((test) => {
    const status = testStatus(record, test.id);

    if (status === 'review' || status === 'invalid') counts[status] += 1;
  });

  return (
    <>
      <div className={styles['title-row']}>
        <div className={styles.title}>參數表</div>
        <Button onClick={onBack}>回到總覽</Button>
      </div>
      <div className={styles.buttons}>
        {counts.review > 0 && <Tag color="orange">待覆核 {counts.review}</Tag>}
        {counts.invalid > 0 && <Tag color="red">無效 {counts.invalid}</Tag>}
        <Button onClick={() => setSaved(saveRecordPresets(record))} type="primary">
          存成圖層參數預設
        </Button>
        {saved && (
          <Tag color={saved.length ? 'green' : 'default'}>
            {saved.length ? `已存成：${saved.join('、')}` : '還沒有可以存的參數'}
          </Tag>
        )}
        <Button onClick={() => setApplied(applyRecordDevSettings(record))}>套用到開發設定</Button>
        {applied && (
          <Tag color={applied.length ? 'green' : 'default'}>
            {applied.length ? `已寫入開發設定：${applied.join('、')}` : '還沒有進階參數可以套用'}
          </Tag>
        )}
      </div>
      <div className={styles.table}>
        <div className={`${styles.row} ${styles.head} ${styles.sheet}`}>
          <span>參數</span>
          <span>值</span>
          <span>可接受範圍</span>
          <span>來源</span>
          <span>狀態</span>
        </div>
        {rows.map(({ key, status, test }) => {
          const param = record.parameters[key];
          const { label = key, unit = '' } = PARAMETER_LABELS[key] ?? {};
          const isCoupon = param && record.coupons[param.source];

          return (
            <div className={`${styles.row} ${styles.sheet}`} key={`${test.id}-${key}`}>
              <span>{label}</span>
              <span>{param ? `${param.value} ${unit}` : '—'}</span>
              <span>{param?.ranges?.map(([lo, hi]) => (lo === hi ? `${lo}` : `${lo}～${hi}`)).join('、') ?? ''}</span>
              <span>
                {isCoupon ? (
                  <Button onClick={() => onOpenCoupon(param.source)} size="small" type="link">
                    {param.source}
                  </Button>
                ) : param ? (
                  '固定值'
                ) : (
                  test.id
                )}
              </span>
              <span>
                {status === 'chosen' && <Tag color="green">已選</Tag>}
                {status === 'skipped' && <Tag color="purple">跳過</Tag>}
                {status === 'review' && <Tag color="orange">待覆核</Tag>}
                {!['chosen', 'review', 'skipped'].includes(status) && <Tag>沿用</Tag>}
              </span>
            </div>
          );
        })}
      </div>
      <div className={styles.hint}>
        點來源可以回到那張試片的照片、選擇、測試時間與對焦距離。「沿用」表示這項還沒測；「跳過」表示指定了固定值、不測。「存成圖層參數預設」會把點陣與線的參數各存成一個預設，可以在圖層面板套用；同名的舊預設會被取代，有待覆核的項目時請先確認。「套用到開發設定」會把量到的進階參數寫進這台電腦的 HEXA II 開發設定（之後的匯出都會用到，其他欄位不動）。整份記錄已經存在電腦上的資料夾裡。
      </div>
    </>
  );
};

export default ParamSheet;
