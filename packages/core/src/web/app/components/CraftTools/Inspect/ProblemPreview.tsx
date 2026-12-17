import React, { useState } from 'react';

import { Alert, Button, theme } from 'antd';

import type { Piece } from '../types';

import type { ContourError } from './geometry';
import styles from './Inspect.module.scss';
import type { RepairPlan } from './repair';

interface ProblemPreviewProps {
  error: ContourError;
  onPreview?: () => void;
  pieces: Piece[];
  plan: null | RepairPlan;
  scope: string;
  zh: boolean;
}

function describe(ring: ContourError['ring']) {
  return `${ring.piece.layer} #${ring.id + 1}`;
}

export default function ProblemPreview({ error, onPreview, pieces, plan, scope, zh }: ProblemPreviewProps) {
  const { token } = theme.useToken();
  const [zoom, setZoom] = useState(false);
  const [end, setEnd] = useState(false);
  const { other, point, reason, ring } = error;
  const t = (tw: string, en: string) => (zh ? tw : en);
  const shifts = plan?.sites.filter((site) => site.kind === 'separate') ?? [];
  const trims = plan?.sites.filter((site) => site.kind === 'trim').length ?? 0;
  const joins = plan?.sites.filter((site) => site.kind === 'close').length ?? 0;
  const messages = {
    crossing: shifts.length
      ? t('零件面積交疊', 'Overlapping parts')
      : t('兩條輪廓相交或接觸', 'Contours cross or touch'),
    degenerate: zh ? '輪廓太小或沒有面積' : 'Contour is too small or has no area',
    gap: zh ? '輪廓間距小於量測精度（0.01 mm）' : 'Gap below measurement precision (0.01 mm)',
    open: plan
      ? t('切線未接合', 'Unjoined cut paths')
      : t('輪廓未封閉，請檢查起點與終點', 'Open contour. Check both endpoints'),
    self: zh ? '同一輪廓自交或接觸' : 'Contour crosses or touches itself',
  };
  const points = reason === 'open' && ring.path.lastSegment ? [point, ring.path.lastSegment.point] : [point];
  const { x, y } = points[end ? 1 : 0];
  const location = `X ${x.toFixed(2)} mm · Y ${y.toFixed(2)} mm`;
  const span = reason === 'self' || reason === 'gap' ? 1 : 12;
  const left = zoom ? x - span / 2 : Math.min(x, ...pieces.map((p) => p.x));
  const top = zoom ? y - span / 2 : Math.min(y, ...pieces.map((p) => p.y));
  const width = zoom ? span : Math.max(x, ...pieces.map((p) => p.x + p.width)) - left;
  const height = zoom ? span : Math.max(y, ...pieces.map((p) => p.y + p.height)) - top;
  const unit = Math.max(width, height, 0.1) / 370;
  const pad = 18 * unit;
  const viewBox = [left - pad, top - pad, width + 2 * pad, height + 2 * pad].join(' ');

  return (
    <div className={styles.workbench} style={{ color: token.colorText }}>
      <section className={styles.preview}>
        <div className={styles.controls}>
          <b>{zh ? '問題位置' : 'Problem location'}</b>
          <span>{location}</span>
        </div>
        <svg aria-label={zh ? '切線問題定位' : 'Contour issue'} fill="none" viewBox={viewBox}>
          {pieces.map((piece) => (
            <path d={piece.d} key={piece.id} stroke={token.colorTextDescription} strokeWidth={unit} />
          ))}
          <path d={ring.path.pathData} stroke={token.colorPrimary} strokeWidth={unit * 2} />
          {other && <path d={other.path.pathData} stroke={token.colorPrimary} strokeWidth={unit * 2} />}
          {points.map((p, i) => (
            <circle cx={p.x} cy={p.y} key={i} r={unit * 9} stroke={token.colorError} strokeWidth={unit * 2} />
          ))}
        </svg>
        <div className={styles.controls}>
          <Button onClick={() => setZoom(!zoom)}>
            {zoom ? (zh ? '顯示全部' : 'Fit drawing') : zh ? '放大此處' : 'Zoom to issue'}
          </Button>
          {points.length === 2 && (
            <Button
              onClick={() => {
                setEnd(!end);
                setZoom(true);
              }}
            >
              {end ? (zh ? '查看起點' : 'Show start') : zh ? '查看終點' : 'Show end'}
            </Button>
          )}
        </div>
      </section>
      <section className={styles.panel}>
        <div className={styles.controlsScroll}>
          {scope && <Alert message={scope} type="info" />}
          {error.contacts > 0 && (
            <div className={styles.regionNote} style={{ background: token.colorInfoBg }}>
              {t(
                `已略過 ${error.contacts} 組僅邊界接觸的輪廓，這些切線會保留。`,
                `${error.contacts} pairs touch only at their boundaries. Their cuts will be preserved.`,
              )}
            </div>
          )}
          <Alert
            description={`${describe(ring)}${other ? ' / ' + describe(other) : ''} · ${location}`}
            message={`${onPreview ? (zh ? '可修復' : 'Repair available') : zh ? '未檢查' : 'Not checked'} · ${messages[reason]}`}
            showIcon
            type="warning"
          />
          <div className={styles.note} style={{ color: token.colorTextSecondary }}>
            {shifts.length
              ? t(
                  `保留零件尺寸與榫形，將 ${shifts[0].kept} 整件平移 ${+shifts[0].size.toFixed(3)} mm 避開交疊。請確認其他圖層與排版。`,
                  `Move ${shifts[0].kept} by ${+shifts[0].size.toFixed(3)} mm without changing its shape. Check the placement and other layers.`,
                )
              : joins + trims > 0
                ? t(
                    `可接合 ${joins} 處缺口、修剪 ${trims} 段多餘短線。只處理 0.10 mm 以內的接點，不會直接連接相距很遠的起終點。`,
                    `Close ${joins} gaps and trim ${trims} overruns. Only junctions within 0.10 mm are eligible.`,
                  )
                : onPreview
                  ? zh
                    ? '紅圈內有微小自交。可沿原曲線裁掉小圈，先比較修復前後的差異，再決定是否套用。'
                    : 'A small loop can be trimmed at the crossing. Compare both outlines before applying.'
                  : reason === 'self'
                    ? zh
                      ? '僅能自動修復可單獨裁除、最大尺寸不超過 0.10 mm 的小圈，且須通過整圖複查。請手動確認紅圈位置。'
                      : 'Only isolated loops up to 0.10 mm that pass a full recheck can be trimmed. Review this crossing manually.'
                    : zh
                      ? '藍色是有問題的輪廓，紅圈標出位置。請回到畫布修正後再檢查。'
                      : 'Red circles mark the issue on the blue contours. Adjust these cuts on the canvas and check again.'}
          </div>
        </div>
        {onPreview && (
          <div className={styles.row}>
            <Button onClick={onPreview} type="primary">
              {zh ? '預覽自動修復' : 'Preview auto-repair'}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
