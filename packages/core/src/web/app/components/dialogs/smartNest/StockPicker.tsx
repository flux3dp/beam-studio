import React, { useEffect, useMemo, useRef, useState } from 'react';

import { CameraOutlined, DownOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';

import constant from '@core/app/actions/beambox/constant';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import { expandToGroups, splitIntoUnits } from '@core/app/svgedit/group/crossLayerGroup';
import selectionManager from '@core/app/svgedit/selection';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import workareaManager from '@core/app/svgedit/workarea';
import useI18n from '@core/helpers/useI18n';

import getNestElements from '../getNestElements';
import styles from '../SvgNestButtons.module.scss';

import type { scanCamera } from './cameraSource';
import type { CameraStock, Size } from './cameraStock';
import { canFit, stockPath } from './cameraStock';
import { NestOverlay } from './NestOverlay';
import type { NestReport } from './placement';
import { bounds } from './placement';
import { onReferenceLayer, readStock, stockOptions } from './stock';

type Scan = Awaited<ReturnType<typeof scanCamera>>;
export type Material = CameraStock | SVGElement | undefined;

interface Props {
  busy: boolean;
  inch: boolean;
  onChange: (material: Material) => void;
  onScanning: (scanning: boolean) => void;
  onUnavailable: (unavailable: boolean) => void;
  report: NestReport | null;
  rotate: boolean;
  scanning: boolean;
  spacing: number;
  value: Material;
}

function partSizes(selection: Element[] = []) {
  // Reading a candidate must not dismantle the editor's temporary selection.
  const selected = selection.length
    ? selection.filter((el): el is SVGElement => el instanceof SVGElement && el.isConnected)
    : selectionManager.getSelectedElements();
  const elements = (selected.length ? selected : getNestElements()).flatMap((el) =>
    el.getAttribute('data-tempgroup') === 'true' ? (Array.from(el.children) as SVGElement[]) : [el],
  );
  const sources = expandToGroups(elements.filter((el) => !onReferenceLayer(el)));

  return splitIntoUnits(sources).map((unit) =>
    getBBoxFromElements(unit as SVGGraphicsElement[], { ignoreRotation: false }),
  );
}

function describe(value: Material) {
  const area = workareaManager.boundary;
  const stock = value instanceof SVGElement ? readStock(value, area) : value?.stock;
  const { maxX, maxY, minX, minY } = stock ? bounds(stock.outline) : area;
  const width = maxX - minX;
  const height = maxY - minY;

  return { d: stock && stockPath(stock), height, viewBox: [minX, minY, width, height].join(' '), width };
}

export const StockPicker = ({
  busy,
  inch,
  onChange,
  onScanning,
  onUnavailable,
  report,
  rotate,
  scanning,
  spacing,
  value,
}: Props) => {
  const {
    beambox: {
      document_panel,
      preview_modes,
      tool_panels: { _nest: lang },
    },
  } = useI18n();
  const [refs, setRefs] = useState(stockOptions);
  const [scan, setScan] = useState<Scan>();
  const [failure, setFailure] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  const photo = useCameraPreviewStore((s) => (s.isClean || s.isLiveMode || s.isDrawing ? '' : s.backgroundUrl));
  const canvas = useCanvasesStore((s) => s.activeCanvasId);
  const selection = useSelectedElementStore((s) => s.selectedElements);
  const camera = value instanceof SVGElement ? undefined : value;
  const canScan = /^(blob:|data:image\/)/.test(photo);
  const current = scan?.isCurrent() ? scan : undefined;
  const material = useMemo(() => {
    try {
      if (value instanceof SVGElement && !refs.includes(value)) return;

      return describe(value);
    } catch {
      return;
    }
  }, [value, refs]);

  const sizes = useMemo(() => {
    if (!current || busy) return [];

    try {
      return partSizes(selection);
    } catch {
      // Selection bounds may be unavailable during a canvas switch.
      return [];
    }
  }, [busy, current, selection]);
  const options = current?.sheets.filter((sheet) => busy || canFit(sheet, sizes, spacing, rotate)) ?? [];
  const stale = Boolean(camera && !current);
  const available = !camera || options.includes(camera);

  useEffect(() => {
    if (!busy) onUnavailable(!available);
  }, [available, busy, onUnavailable]);

  const size = ({ height, width }: Size) => {
    const length = (n: number) => Number((n / constant.dpmm / (inch ? 25.4 : 1)).toFixed(inch ? 3 : 1));

    return length(width) + ' × ' + length(height) + (inch ? ' in' : ' mm');
  };
  const refName = (el: SVGElement) => el.getAttribute('data-object-name') || '#' + el.id.replace(/^svg_/, '');
  const cameraName = (index: number) => (preview_modes?.camera ?? lang.stock) + ' ' + (index + 1);
  const title =
    value instanceof SVGElement
      ? refName(value)
      : camera && available
        ? cameraName(options.indexOf(camera))
        : document_panel.workarea;

  useEffect(() => {
    setRefs(stockOptions());
  }, [canvas]);

  useEffect(() => {
    setScan(undefined);
    setFailure(false);
    onScanning(false);

    return () => request.current?.abort();
  }, [photo, canvas, onScanning]);

  const find = async () => {
    request.current?.abort();

    const controller = new AbortController();
    const { signal } = controller;

    request.current = controller;
    setFailure(false);
    onScanning(true);
    try {
      const { scanCamera } = await import('./cameraSource');

      if (signal.aborted) return;

      const next = await scanCamera(signal);

      if (signal.aborted || !next.isCurrent()) return;

      setScan(next);

      const parts = partSizes();
      const first = next.sheets.find((sheet) => canFit(sheet, parts, spacing, rotate));

      if (first) onChange(first);
    } catch {
      if (!signal.aborted) setFailure(true);
    } finally {
      if (!signal.aborted) onScanning(false);
    }
  };

  return (
    <div className={styles.material}>
      <div className={styles.source}>
        <label htmlFor="svg-nest-stock">{lang.stock}</label>
        {canScan && (
          <Button
            className={styles.detect}
            disabled={busy}
            icon={current ? <ReloadOutlined /> : <CameraOutlined />}
            loading={scanning}
            onClick={find}
            size="small"
            type="link"
          >
            {lang.camera_find}
          </Button>
        )}
      </div>
      <div className={styles.picker}>
        <div aria-hidden className={styles.thumbnail}>
          {camera && !available && <CameraOutlined />}
          {material && available && (
            <svg viewBox={material.viewBox}>
              {material.d ? (
                <path d={material.d} fillRule="evenodd" />
              ) : (
                <rect height="100%" width="100%" x={workareaManager.boundary.minX} y={workareaManager.boundary.minY} />
              )}
            </svg>
          )}
        </div>
        <div aria-hidden className={styles.description}>
          <strong>{available && material ? title : camera ? (preview_modes?.camera ?? lang.stock) : lang.stock}</strong>
          <span>{material ? size(material) : '—'}</span>
        </div>
        <DownOutlined aria-hidden />
        <select
          aria-describedby="svg-nest-stock-hint"
          disabled={busy || scanning}
          id="svg-nest-stock"
          onChange={({ target }) => {
            setFailure(false);
            onChange(
              options.find((sheet) => 'photo:' + sheet.id === target.value) ??
                refs.find((el) => el.id === target.value),
            );
          }}
          onFocus={() => setRefs(stockOptions())}
          value={camera ? 'photo:' + camera.id : (value?.id ?? '')}
        >
          <option value="">{document_panel.workarea}</option>
          {((value instanceof SVGElement && !refs.includes(value)) || !available) && (
            <option disabled value={camera ? 'photo:' + camera.id : value?.id}>
              {lang.invalid_stock}
            </option>
          )}
          {refs.map((el) => (
            <option key={el.id} value={el.id}>
              {refName(el)}
            </option>
          ))}
          {options.map((sheet, index) => (
            <option key={sheet.id} value={'photo:' + sheet.id}>
              {cameraName(index)} · {size(sheet)}
            </option>
          ))}
        </select>
      </div>
      {!camera && busy && report?.type === 'ready' && <NestOverlay report={report} stock={report.stock} />}
      {camera && current && available && <NestOverlay report={report} stock={camera.stock} />}
      {camera && current && !busy && options.length > 0 && (
        <svg aria-hidden className={styles.photo} viewBox={[0, 0, current.width, current.height].join(' ')}>
          <image height={current.height} href={current.url} preserveAspectRatio="none" width={current.width} />
          {options.map((sheet) => (
            <path
              className={sheet === camera ? styles.chosen : undefined}
              d={stockPath(sheet.stock)}
              fillRule="evenodd"
              key={sheet.id}
              onClick={() => onChange(sheet)}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      )}
      {!busy && (
        <div aria-live="polite" className={styles.hint} id="svg-nest-stock-hint">
          {failure || stale || !available || (current && !options.length) ? (
            <span role="alert">{stale && !failure && !current ? lang.camera_stale : lang.camera_empty}</span>
          ) : camera ? (
            lang.camera_hint
          ) : (
            lang.stock_hint
          )}
        </div>
      )}
    </div>
  );
};
