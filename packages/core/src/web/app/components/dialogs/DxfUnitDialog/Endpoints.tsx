import React, { useMemo, useState } from 'react';

import { Button, Select } from 'antd';

import { toBcp47 } from '@core/helpers/locale-codes';
import useI18n from '@core/helpers/useI18n';

import styles from './index.module.scss';
import type { EndpointRow } from './inspectEndpoints';
import { outline } from './inspectEndpoints';

export function Endpoints({ factor, rows }: { factor: null | number; rows: EndpointRow[] }) {
  const lang = useI18n();
  const t = lang.beambox.popup.import_dxf;
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [open, setOpen] = useState(false);
  const row = rows[index];
  const format = useMemo(
    () => new Intl.NumberFormat(toBcp47(), { maximumFractionDigits: 6, minimumFractionDigits: 2 }),
    [],
  );
  const view = useMemo(() => (open && row ? outline(row, zoom) : null), [open, row, zoom]);

  if (factor === null) return null;

  const number = (v: number) => (v > 0 && v < 0.000001 ? '< ' + format.format(0.000001) : format.format(v));
  const label = (item: EndpointRow) =>
    '#' +
    item.number +
    ' · ' +
    lang.beambox.right_panel.layer_panel.layers.layer +
    ' ' +
    item.layer +
    ' · ' +
    (item.closed ? t.endpoint_closed : t.endpoint_open) +
    ' · ' +
    number(item.gap * factor) +
    ' mm';

  if (!rows.length) return <div className={styles.hint}>{t.endpoint_scope}</div>;

  return (
    <details className={styles.check} id="dxf-endpoints" onToggle={(e) => setOpen(e.currentTarget.open)} open={open}>
      <summary>
        {t.check_endpoints} ({rows.length})
      </summary>
      {view && (
        <>
          {rows.length > 1 && (
            <Select
              aria-label={t.check_endpoints}
              className={styles.control}
              onChange={(i) => {
                setIndex(i);
                setZoom(false);
              }}
              options={rows.map((r, i) => ({ label: label(r), value: i }))}
              value={index}
            />
          )}
          <div className={styles.inspect}>
            <output aria-live="polite">{label(row)}</output>
            {row.gap > 0 && (
              <Button aria-pressed={zoom} onClick={() => setZoom(!zoom)} size="small">
                {zoom ? lang.topbar.menu.zoom_out : lang.topbar.menu.zoom_in}
              </Button>
            )}
          </div>
          <svg aria-label={label(row)} className={styles.outline} role="img" viewBox="0 0 320 128">
            <path d={view.d} fill="none" stroke="currentColor" strokeWidth="1.4" />
            {row.gap > 0 && (
              <line
                stroke="currentColor"
                strokeDasharray="2 4"
                x1={view.a[0]}
                x2={view.b[0]}
                y1={view.a[1]}
                y2={view.b[1]}
              />
            )}
            {[view.a, view.b].map(([x, y], i) => (
              <circle className={row.closed ? styles.closed : styles.open} cx={x} cy={y} key={i} r={4} stroke="white" />
            ))}
          </svg>
          <div className={styles.hint}>{t.endpoint_scope}</div>
        </>
      )}
    </details>
  );
}
