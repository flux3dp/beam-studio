import React, { useState } from 'react';

import { Alert, Modal, theme } from 'antd';
import { sprintf } from 'sprintf-js';

import { dpmm } from '@core/app/actions/beambox/constant';
import { useStorageStore } from '@core/app/stores/storageStore';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import useI18n from '@core/helpers/useI18n';

import type { Segment } from './geometry';
import { applyTrim, type TrimSession } from './session';

interface IntersectionTrimProps {
  onClose: () => void;
  session: TrimSession;
}

const path = ({ end, start }: Segment) => 'M' + start.x + ' ' + start.y + 'L' + end.x + ' ' + end.y;

export function IntersectionTrim({ onClose, session }: IntersectionTrimProps) {
  useNewShortcutsScope();

  const { global, simplify_preview, trim_intersections: t } = useI18n();
  const { token } = theme.useToken();
  const isInch = useStorageStore((state) => state.isInch);
  const [stale, setStale] = useState(false);
  const { length, removed, retained } = session.plan;
  const mm = length / dpmm;
  const amount = isInch ? (mm / 25.4).toFixed(4) : mm.toFixed(2);
  const display = Number(amount) ? amount : isInch ? '< 0.0001' : '< 0.01';
  const summary = sprintf(t.summary, display + (isInch ? ' in' : ' mm'));
  const xs = retained.flatMap(({ end, start }) => [start.x, end.x]);
  const ys = retained.flatMap(({ end, start }) => [start.y, end.y]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const width = Math.max(...xs) - x;
  const height = Math.max(...ys) - y;
  // Focus on the gap if a full view would merge the markers or obscure the dashed section.
  const fit = Math.max(width / 420, height / 200);
  const unit = Math.min(fit, length / 48);
  const cx = unit < fit ? (removed.start.x + removed.end.x) / 2 : x + width / 2;
  const cy = unit < fit ? (removed.start.y + removed.end.y) / 2 : y + height / 2;
  const box = [cx - 240 * unit, cy - 130 * unit, 480 * unit, 260 * unit];
  const apply = () => {
    if (applyTrim(session)) onClose();
    else setStale(true);
  };

  return (
    <Modal
      cancelText={global.cancel}
      centered
      maskClosable={false}
      okButtonProps={{ disabled: stale }}
      okText={global.apply}
      onCancel={onClose}
      onOk={apply}
      open
      title={t.title}
    >
      <svg
        aria-label={summary}
        role="img"
        stroke={token.colorError}
        strokeWidth={unit * 2.5}
        style={{ background: token.colorFillAlter, borderRadius: token.borderRadius }}
        viewBox={box.join(' ')}
        width="100%"
      >
        <path d={retained.map(path).join('')} stroke={token.colorText} />
        <path d={path(removed)} strokeDasharray={[unit * 7, unit * 5].join(' ')} />
        {[removed.start, removed.end].map(({ x, y }, i) => (
          <circle cx={x} cy={y} fill={token.colorBgElevated} key={i} r={unit * 5} />
        ))}
      </svg>
      <strong>{summary}</strong>
      {stale && <Alert message={simplify_preview.stale} showIcon type="warning" />}
    </Modal>
  );
}
