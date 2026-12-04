import React, { useState } from 'react';

import { Button, Tag } from 'antd';

import { GALVO_DEV_SETTING_FIELDS, galvoDevDefaults, isGalvoDevFieldActive } from '@core/app/constants/galvo-dev-settings';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { dpiValueMap } from '@core/app/constants/resolutions';
import { useStorageStore } from '@core/app/stores/storageStore';
import { getDefaultConfig, moduleBaseConfig } from '@core/helpers/layer/layer-config-helper';

import { PARAMETER_LABELS, TEST_DEFAULTS } from './constants';
import { applyRecordDevSettings, couponDevSettings, recordDevBase, recordDevSettings, saveRecordPresets } from './exportPresets';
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
  const stored = useStorageStore((state) => state['galvo-dev-settings']);
  // the settings the finished picture (5-1) is exported with: everything the record has, nothing held back
  const base = recordDevBase(record, stored);
  const derived = recordDevSettings(record, base);
  const inForce: Record<string, unknown> = { ...galvoDevDefaults, ...couponDevSettings(record, '5-1', stored) };
  const origin = (key: string): string =>
    key in derived ? '測試結果' : key in base ? '沿用開發設定' : key in TEST_DEFAULTS ? '測試預設' : '匯出程式預設';
  const show = (value: unknown): string => (Array.isArray(value) ? value.join(' × ') : value === '' ? '（空）' : String(value));
  const layerBase: Record<string, unknown> = {
    ...moduleBaseConfig[record.head === 'GALVO_CO2' ? LayerModule.GALVO_CO2 : LayerModule.GALVO_MOPA],
    dpi: dpiValueMap[getDefaultConfig().dpi ?? 'medium'],
  };
  /** what a parameter no test has answered yet is engraved with meanwhile */
  const meanwhile = (key: string): null | { from: string; value: unknown } =>
    key in inForce
      ? { from: origin(key), value: inForce[key] }
      : layerBase[key] !== undefined
        ? { from: key === 'dpi' ? '偏好設定' : '圖層預設', value: layerBase[key] }
        : null;
  const tested = new Set(rows.map((r) => r.key));
  const others = [
    ...Object.keys(layerBase)
      .filter((key) => !tested.has(key) && PARAMETER_LABELS[key])
      .map((key) => ({ from: '圖層預設', key, label: PARAMETER_LABELS[key].label, unit: PARAMETER_LABELS[key].unit, value: layerBase[key] })),
    ...GALVO_DEV_SETTING_FIELDS.filter(
      (field) => !tested.has(field.key) && isGalvoDevFieldActive(field, inForce.galvo_strategy as string | undefined),
    ).map((field) => ({ from: origin(field.key), key: field.key, label: field.label, unit: field.unit ?? '', value: inForce[field.key] })),
  ];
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
              <span>{param ? `${param.value} ${unit}` : meanwhile(key) ? `${show(meanwhile(key)!.value)} ${unit}` : '—'}</span>
              <span>{param?.ranges?.map(([lo, hi]) => (lo === hi ? `${lo}` : `${lo}～${hi}`)).join('、') ?? ''}</span>
              <span>
                {isCoupon ? (
                  <Button onClick={() => onOpenCoupon(param.source)} size="small" type="link">
                    {param.source}
                  </Button>
                ) : param ? (
                  '固定值'
                ) : (
                  `${test.id}${meanwhile(key) ? `（未測，${meanwhile(key)!.from}）` : ''}`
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
        <div className={`${styles.row} ${styles.head} ${styles.sheet}`}>
          <span>不在測試範圍內</span>
          <span>值</span>
          <span />
          <span>來源</span>
          <span />
        </div>
        {others.map(({ from, key, label, unit, value }) => (
          <div className={`${styles.row} ${styles.sheet}`} key={key} title={key}>
            <span>{label}</span>
            <span style={{ overflowWrap: 'anywhere' }}>
              {show(value)} {unit}
            </span>
            <span />
            <span>{from}</span>
            <span />
          </div>
        ))}
      </div>
      <div className={styles.hint}>
        點來源可以回到那張試片的照片、選擇、測試時間與對焦距離。下半部是沒有測試會去量的參數，列的是驗收圖片（5-1）匯出時實際生效的值：「沿用開發設定」是新增記錄時複製進來的，「測試預設」是試片一律使用的值（色階 linear、起點補償與結尾處理關閉），「匯出程式預設」是這一版 Beam Studio 記載的 swiftray 預設。密度上下限只套用在驗收圖片，其他試片的黑色一律打滿。「沿用」表示這項還沒測；「跳過」表示指定了固定值、不測。「存成圖層參數預設」會把點陣與線的參數各存成一個預設，可以在圖層面板套用；同名的舊預設會被取代，有待覆核的項目時請先確認。「套用到開發設定」會把量到的進階參數寫進這台電腦的 HEXA II 開發設定（之後的匯出都會用到，其他欄位不動）。整份記錄已經存在電腦上的資料夾裡。
      </div>
    </>
  );
};

export default ParamSheet;
