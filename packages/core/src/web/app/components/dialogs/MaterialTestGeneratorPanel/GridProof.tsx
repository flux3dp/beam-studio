import React, { useRef, useState } from 'react';

import { Modal } from 'antd';

import useI18n from '@core/helpers/useI18n';

import { axisLabels, axisUnits } from './axisLabels';
import type { SvgInfo } from './generateSvgInfo';
import styles from './GridProof.module.scss';
import type { paramString } from './paramString';
import type { TableSetting } from './TableSetting';

interface GridProofProps {
  cells: SvgInfo[];
  columns: number;
  dimensions: string;
  engrave: boolean;
  onClose: () => void;
  settings: TableSetting;
}

/** Keep the same row-major order and physical units as the engraved grid. */
export default function GridProof({ cells, columns, dimensions, engrave, onClose, settings }: GridProofProps) {
  const { beambox, global, inner_engraving_settings, material_test_generator: t } = useI18n();
  const labels = axisLabels(beambox.right_panel.laser_panel, inner_engraving_settings);
  const units = axisUnits('mm');
  const [y, x] = Object.entries(settings)
    .sort(([, a], [, b]) => a.selected - b.selected)
    .map(([key]) => key as keyof typeof paramString);
  const [index, setIndex] = useState(0);
  const table = useRef<HTMLTableElement>(null);
  const selected = cells[index];
  const value = (key: keyof typeof paramString, cell: SvgInfo) =>
    [cell[key], units[key]].filter((v) => v !== undefined).join(' ');
  const name = (cell: SvgInfo) => `${labels[x]} ${value(x, cell)} · ${labels[y]} ${value(y, cell)}`;
  const navigate = (event: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const moves: Record<string, number> = {
      ArrowDown: i + columns,
      ArrowLeft: i % columns === 0 ? i : i - 1,
      ArrowRight: i % columns === columns - 1 ? i : i + 1,
      ArrowUp: i - columns,
      End: i - (i % columns) + columns - 1,
      Home: i - (i % columns),
    };
    const next = moves[event.key];

    if (next === undefined) return;

    event.preventDefault();

    if (next >= 0 && next < cells.length) table.current?.querySelectorAll('button')[next]?.focus();
  };

  return (
    <Modal
      centered
      footer={null}
      onCancel={onClose}
      open
      title={`${t.title} · ${global.preview}`}
      width={Math.min(980, Math.max(560, columns * 72 + 132))}
    >
      <div className={styles.meta}>
        <span>
          {engrave ? t.engrave : t.cut} · {dimensions}
        </span>
        <strong>
          {columns} × {cells.length / columns}
        </strong>
      </div>
      <div className={styles.readout}>
        <span>
          X · {labels[x]} <strong>{value(x, selected)}</strong>
        </span>
        <span>
          Y · {labels[y]} <strong>{value(y, selected)}</strong>
        </span>
        <code>{selected.name}</code>
        <span aria-hidden className={styles.keys}>
          ← ↑ ↓ →
        </span>
      </div>
      <div className={styles.scroll}>
        <table aria-label={t.table_settings} className={styles.grid} ref={table}>
          <thead>
            <tr>
              <th>Y ↓ · X →</th>
              {cells.slice(0, columns).map((cell, i) => (
                <th className={i === index % columns ? styles.active : undefined} key={i} scope="col">
                  {cell[x]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: cells.length / columns }, (_, r) => (
              <tr key={r}>
                <th className={r === Math.floor(index / columns) ? styles.active : undefined} scope="row">
                  {cells[r * columns][y]}
                </th>
                {cells.slice(r * columns, r * columns + columns).map((cell, c) => {
                  const i = r * columns + c;

                  return (
                    <td
                      className={r === Math.floor(index / columns) || c === index % columns ? styles.axis : undefined}
                      key={i}
                    >
                      <button
                        aria-label={name(cell)}
                        aria-pressed={index === i}
                        onClick={() => setIndex(i)}
                        onFocus={() => setIndex(i)}
                        onKeyDown={(e) => navigate(e, i)}
                        tabIndex={index === i ? 0 : -1}
                        type="button"
                      >
                        <span className={engrave ? styles.solid : undefined} />
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}
