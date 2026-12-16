import React, { useLayoutEffect, useRef, useState } from 'react';

import { Alert, Button, InputNumber } from 'antd';

import browser from '@core/implementations/browser';

import { checkLabel } from '../checkLabels';
import controls from '../Controls.module.scss';
import styles from '../PcbPrototype.module.scss';
import type { Geometry, Hole, Side } from '../types';

import { csvHeader, official, opulo, revision } from './import';
import { type inspectStock, sensorStock, type Stock } from './model';

interface Props {
  faces: Record<Side, Geometry>;
  holes: Hole[];
  onChange: (stock?: Stock) => void;
  report?: ReturnType<typeof inspectStock>;
  stock?: Stock;
  zh: boolean;
}

export function StockPanel({ faces, onChange, report: status, stock, zh }: Props) {
  const t = (en: string, tw: string) => (zh ? tw : en);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ring, setRing] = useState<null | number>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    setBusy(false);

    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [stock, faces, onChange]);

  async function load(file: File) {
    pending.current?.abort();

    const operation = new AbortController();

    pending.current = operation;
    setBusy(true);
    setError('');
    try {
      const { loadStock } = await import('./workerClient');
      const result = await loadStock(file, ring ?? undefined, operation.signal);

      if (!operation.signal.aborted) onChange(result);
    } catch (e) {
      if (!operation.signal.aborted) setError((e as Error).message);
    } finally {
      if (!operation.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className={styles.group}>
      <div className={controls.header}>
        <h3>{stock ? t('Pre-plated stock', '預鍍孔板材') : t('Plain stock', '一般板材')}</h3>
        {stock && (
          <Button
            disabled={busy}
            onClick={() => {
              setError('');
              onChange(undefined);
            }}
            size="small"
            type="link"
          >
            {t('Switch to plain stock', '改用一般板材')}
          </Button>
        )}
      </div>
      {stock && status ? (
        <>
          <div className={controls.readout}>
            <div className={controls.header}>
              <b>{stock.id}</b>
              <small>Rev. {stock.revision}</small>
            </div>
            <small>
              {stock.width} × {stock.height} mm · {stock.vias.length} {t('stock holes', '個既有孔')}
            </small>
            <span>
              {status.existing.length} {t('matched', '個已配對')} · {status.unused.length} {t('unused', '個未使用')}
            </span>
          </div>
          <small>
            {stock.outline === 'rectangle'
              ? t(
                  'Rectangular template. Check the board shape, notches and cutouts.',
                  '以矩形板材計算，請核對實物的形狀、缺口與挖空。',
                )
              : t(
                  'ZIP outline checked. Verify the physical blank before use.',
                  '已比對 ZIP 板框，使用前請核對板材實物。',
                )}
          </small>
          {status.issues.length ? (
            <Alert
              description={t(
                'Check the stock revision and local coordinates. Unused plated holes can connect both faces.',
                '請核對板材版本與相對座標，未使用的預鍍孔也可能連通兩面。',
              )}
              message={checkLabel(status.issues[0], zh)}
              showIcon
              type="error"
            />
          ) : (
            <small>
              {t(
                'Skip drilling matched holes. Check connections on both faces.',
                '配對的孔不需重鑽，請核對雙面的導通狀態。',
              )}
            </small>
          )}
        </>
      ) : stock ? (
        <p>{t('Checking stock…', '正在檢查板材…')}</p>
      ) : (
        <p>
          {t(
            'For pre-plated stock, load the blank’s template to match existing holes.',
            '如需使用預鍍孔板材，請匯入空白板材模板來配對既有孔。',
          )}
        </p>
      )}
      <div className={controls.templates}>
        <input
          accept=".brd,.zip,.csv"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];

            event.target.value = '';

            if (file) void load(file);
          }}
          ref={picker}
          type="file"
        />
        <Button loading={busy} onClick={() => picker.current?.click()}>
          {t('Import template', '匯入模板')}
        </Button>
        <Button
          disabled={busy}
          onClick={() => {
            setError('');
            onChange(sensorStock);
          }}
          type="link"
        >
          {t('Sensor example', 'Sensor 範例')}
        </Button>
      </div>
      {error && <Alert description={error} message={t('Template not applied', '模板未套用')} showIcon type="error" />}
      <details className={controls.more}>
        <summary>{t('ViaGrid files and import formats', 'ViaGrid 檔案與匯入格式')}</summary>
        <div className={styles.group}>
          <p>
            {t(
              'Download an original EAGLE .brd from Opulo and import it here. The Sensor example is a separate 36 × 24 mm test fixture.',
              '請下載 Opulo 的 EAGLE .brd 原檔後匯入。Sensor 為獨立的 36 × 24 mm 測試範例。',
            )}
          </p>
          <div className={styles.actions}>
            {official.map(({ model }) => (
              <Button
                key={model}
                onClick={() =>
                  browser.open(
                    opulo +
                      '/blob/' +
                      revision +
                      '/VIAGRID%20BLANK%20FILES/' +
                      model +
                      '%20STANDARD/EAGLE/VIAGRID_' +
                      model +
                      '_STANDARD.brd',
                  )
                }
                size="small"
              >
                ViaGrid {model} ↗
              </Button>
            ))}
            <Button onClick={() => browser.open(opulo + '/blob/' + revision + '/LICENSE')} size="small" type="link">
              CERN OHL-W v2 ↗
            </Button>
          </div>
          <p>
            {t(
              'ZIP requires the outline and plated drill file. The smaller copper ring on the two faces sets the pad size. For a solid blank, enter the specified ring width before importing.',
              'ZIP 需包含板框與鍍孔鑽檔。取雙面較窄的孔環設定焊盤大小。整面覆銅的板材請在匯入前指定孔環寬度。',
            )}
          </p>
          <label className={styles.field}>
            {t('ZIP ring width (mm)', 'ZIP 孔環寬度 (mm)')}
            <InputNumber<number>
              disabled={busy}
              max={100}
              min={0.001}
              onChange={setRing}
              placeholder={t('Use copper layers', '依銅層判定')}
              step={0.01}
              value={ring}
            />
          </label>
          <p>
            {t(
              'CSV uses mm from the lower-left bounds, Y up. Repeat the ID, revision and size on each row. Pad is the outer diameter. For NPTH, use the bore diameter.',
              'CSV 單位為 mm，從板框外接矩形左下角起算，Y 軸向上。每列填入相同的 ID、版本與尺寸，pad 為焊盤外徑，NPTH 請填孔徑。',
            )}
          </p>
          <code>
            {csvHeader}
            <br />
            Sample,1,36,24,4,6,0.8,1.4,PTH
          </code>
          <p>
            {t(
              'Position, diameter and dimensions must agree within 0.001 mm in CAD. The design stays in place. Verify the physical blank separately.',
              '設計檔的孔位、直徑與板材尺寸差異需在 0.001 mm 內。設計保持原位，請另行確認實物。',
            )}
          </p>
        </div>
      </details>
    </div>
  );
}
