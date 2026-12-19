import React, { memo, useMemo, useState } from 'react';

import { AppstoreOutlined, DownOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Input } from 'antd';

import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';

import { usePreviewLabels } from '../usePreviewLabels';

import styles from './Lab.module.scss';
import { dragKey, mm, size } from './partLabels';
import type { Part } from './types';

export const Thumbnail = memo(function Thumbnail({ color, part }: { color?: string; part: Part }) {
  // A living hinge keeps its flat outline in the parts list.
  const { height: h, width: w } = useMemo(() => {
    if (!part.sheets[0]?.bent) return part;

    let width = 0;
    let height = 0;

    for (const contour of part.sheets[0].contours) {
      for (const [x, y] of contour) {
        width = Math.max(width, Math.abs(x) * 2);
        height = Math.max(height, Math.abs(y) * 2);
      }
    }

    return { height, width };
  }, [part]);
  const margin = Math.max(w, h) * 0.1;
  const count = part.sheets.length;

  return (
    <svg
      aria-hidden
      className={styles.thumb}
      viewBox={[-w / 2 - margin, -h / 2 - margin, w + 2 * margin, h + 2 * margin].join(' ')}
    >
      {part.sheets.map((sheet, index) => {
        const shift = count === 1 ? 0 : margin * (index / (count - 1) - 0.5);
        const d = sheet.contours
          .map((points) => 'M' + points.map(([x, y]) => mm(x) + ' ' + mm(-y)).join('L') + 'Z')
          .join(' ');

        return (
          <path
            d={d}
            fill={color ?? sheet.color}
            fillRule="evenodd"
            key={index}
            stroke="#5c5348"
            strokeOpacity=".66"
            strokeWidth="1"
            transform={'translate(' + shift + ',' + -shift + ')'}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
});

interface LibraryProps {
  colors: Map<string, string | undefined>;
  names: Map<string, string>;
  onAdd: (part: Part) => void;
  parts: Part[];
}

export function Library({ colors, names, onAdd, parts }: LibraryProps) {
  const lang = usePreviewLabels().assembly;
  const canvases = useCanvasesStore((state) => state.canvases);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string[]>([]);
  const search = query.trim().toLocaleLowerCase();
  const expanded = useMemo(() => new Set(open), [open]);
  const { byCanvas, members } = useMemo(() => {
    const byCanvas = new Map<string, Part[]>();
    const members = new Map<string, Part[]>();

    for (const part of parts) {
      const items = byCanvas.get(part.canvasId) ?? [];

      items.push(part);
      byCanvas.set(part.canvasId, items);

      if (part.parentId) {
        const children = members.get(part.parentId) ?? [];

        children.push(part);
        members.set(part.parentId, children);
      }
    }

    return { byCanvas, members };
  }, [parts]);
  const list = useMemo(() => {
    return canvases
      .map((canvas) => {
        const items = byCanvas.get(canvas.id) ?? [];
        const rows = search
          ? items.filter((p) =>
              [names.get(p.id), p.name, canvas.name, size(p)].join(' ').toLocaleLowerCase().includes(search),
            )
          : items.flatMap((p) => {
              if (p.parentId) return [];

              return p.group && expanded.has(p.id) ? [p, ...(members.get(p.id) ?? [])] : [p];
            });

        return { canvas, rows };
      })
      .filter((group) => group.rows.length);
  }, [canvases, names, expanded, byCanvas, members, search]);

  return (
    <aside aria-label={lang.parts} className={styles.library}>
      <h2>
        <AppstoreOutlined />
        {lang.parts}
      </h2>
      <div className={styles.search}>
        <Input
          allowClear
          aria-label={lang.search}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={lang.search}
          prefix={<SearchOutlined />}
          value={query}
        />
      </div>
      <div className={styles.browse}>
        {list.length === 0 && <p>{lang.no_match}</p>}
        {list.map(({ canvas, rows }) => (
          <details key={canvas.id} open>
            <summary>
              <DownOutlined />
              <span>{canvas.name}</span>
              <small>{rows.length}</small>
            </summary>
            {rows.map((part) => (
              <div className={part.parentId ? styles.nested : styles.tile} key={part.id}>
                <button
                  aria-label={lang.add + ' ' + names.get(part.id) + ' · ' + canvas.name}
                  data-assembly-part={part.id}
                  draggable
                  onClick={() => onAdd(part)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(dragKey, part.id);
                    event.dataTransfer.effectAllowed = 'copy';
                  }}
                  title={part.name + ' · ' + size(part)}
                  type="button"
                >
                  <Thumbnail color={colors.get(part.id)} part={part} />
                  <div>
                    <strong>{names.get(part.id)}</strong>
                    <small>{size(part)}</small>
                  </div>
                  <PlusOutlined />
                </button>
                {part.group && !search && (
                  <button
                    aria-expanded={expanded.has(part.id)}
                    className={styles.unfold}
                    onClick={() =>
                      setOpen(expanded.has(part.id) ? open.filter((id) => id !== part.id) : [...open, part.id])
                    }
                    type="button"
                  >
                    <DownOutlined />
                    {lang.group} · {members.get(part.id)?.length ?? 0}
                  </button>
                )}
              </div>
            ))}
          </details>
        ))}
      </div>
      <p className={styles.foot}>{lang.insert_hint}</p>
    </aside>
  );
}
