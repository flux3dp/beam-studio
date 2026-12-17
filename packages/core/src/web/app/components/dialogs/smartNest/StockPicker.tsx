import React, { useEffect, useMemo, useRef, useState } from 'react';

import { BorderOutlined, CameraOutlined, DownOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { sprintf } from 'sprintf-js';

import constant from '@core/app/actions/beambox/constant';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { useSelectedElementStore } from '@core/app/stores/selectedElementStore';
import selectionManager from '@core/app/svgedit/selection';
import workareaManager from '@core/app/svgedit/workarea';
import useI18n from '@core/helpers/useI18n';

import styles from '../SvgNestButtons.module.scss';

import type { scanCamera } from './cameraSource';
import type { CameraStock, Size } from './cameraStock';
import { canFit, stockPath } from './cameraStock';
import { candidates, selectionMembers } from './candidates';
import { NestOverlay } from './NestOverlay';
import OutlinePicker from './OutlinePicker';
import type { NestReport } from './placement';
import { bounds } from './placement';
import { nestPartSizes } from './session';
import SizeFields from './SizeFields';
import type { CustomStock, Dimensions } from './stock';
import { displayDimensions, onReferenceLayer, readStock, sheetFromSize, sizeLimit, stockOptions } from './stock';

type Scan = Awaited<ReturnType<typeof scanCamera>>;
// An unfinished choice must never fall back to the whole work area.
export type Material = 'camera' | 'custom' | 'shape' | CameraStock | CustomStock | SVGElement | undefined;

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

  return nestPartSizes(candidates(selectionMembers(selected)));
}

function describe(value: Material) {
  if (typeof value === 'string') return;

  const area = workareaManager.boundary;
  const stock = value instanceof SVGElement ? readStock(value, area) : value?.stock;
  const { maxX, maxY, minX, minY } = stock ? bounds(stock.outline) : area;
  const width = maxX - minX;
  const height = maxY - minY;

  return { d: stock && stockPath(stock), height, stock, viewBox: [minX, minY, width, height].join(' '), width };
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
  const [elements, setElements] = useState(stockOptions);
  const [draft, setDimensions] = useState<Dimensions>();
  const dimensions = draft && displayDimensions(draft, inch);
  const refs = useMemo(() => elements.filter(onReferenceLayer), [elements]);
  const outlines = useMemo(() => elements.filter((el) => !onReferenceLayer(el)).reverse(), [elements]);
  const [scan, setScan] = useState<Scan>();
  const [failure, setFailure] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  const photo = useCameraPreviewStore((s) => (s.isClean || s.isLiveMode || s.isDrawing ? '' : s.backgroundUrl));
  const canvas = useCanvasesStore((s) => s.activeCanvasId);
  const selection = useSelectedElementStore((s) => s.selectedElements);
  const element = value instanceof SVGElement ? value : undefined;
  const source = typeof value === 'object' && !(value instanceof SVGElement) ? value : undefined;
  const camera = source && 'id' in source ? source : undefined;
  const custom = value === 'custom' || (source && 'kind' in source);
  const shape = value === 'shape' || (element && !onReferenceLayer(element));
  const limit = sizeLimit(inch);
  const maximum = limit.width + ' × ' + limit.height + (inch ? ' in' : ' mm');
  const canScan = /^(blob:|data:image\/)/.test(photo);
  const current = scan?.isCurrent() ? scan : undefined;
  const material = useMemo(() => {
    try {
      if (value instanceof SVGElement && !elements.includes(value)) return;

      return describe(value);
    } catch {
      return;
    }
  }, [value, elements]);

  const sizes = useMemo(() => {
    if (!current || busy) return [];

    try {
      return partSizes(selection);
    } catch {
      // Selection bounds may be unavailable during a canvas switch.
      return [];
    }
    // The geometry observer refreshes elements when selected objects change
    // in place, even though their selection identities have not changed.
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [busy, current, elements, selection]);
  const options = current?.sheets.filter((sheet) => busy || canFit(sheet, sizes, spacing, rotate)) ?? [];
  const stale = Boolean((camera || value === 'camera') && !current);
  const available = Boolean(material && (camera ? options.includes(camera) : !source || source.isCurrent()));
  const overlay = busy && report?.type === 'ready' ? report.stock : material?.stock;

  useEffect(() => {
    if (!busy) onUnavailable(!available);
  }, [available, busy, onUnavailable]);

  const size = ({ height, width }: Size) => {
    const length = (n: number) => Number((n / constant.dpmm / (inch ? 25.4 : 1)).toFixed(inch || custom ? 3 : 1));

    return length(width) + ' × ' + length(height) + (inch ? ' in' : ' mm');
  };
  const cameraLabel = preview_modes?.camera ?? lang.stock;
  const referenceId = ({ id }: SVGElement) =>
    id === 'custom' || id === 'shape' || id.includes(':') ? 'ref:' + id : id;
  const choice = () => {
    if (value === 'camera') return 'photo:';

    if (custom) return 'custom';

    if (shape) return 'shape';

    if (camera) return 'photo:' + camera.id;

    return element ? referenceId(element) : '';
  };
  const sourceId = choice();
  const sources = [
    { id: '', label: document_panel.workarea },
    { id: 'custom', label: lang.custom_size },
    { id: 'shape', label: lang.closed_path },
    ...refs.map((el) => ({
      id: referenceId(el),
      label: el.getAttribute('data-object-name') || '#' + el.id.replace(/^svg_/, ''),
    })),
    ...options.map((sheet, i) => ({
      id: 'photo:' + sheet.id,
      label: cameraLabel + ' ' + (i + 1),
      size: size(sheet),
    })),
  ];
  const selectedSource = sources.find(({ id }) => id === sourceId);
  const title = selectedSource?.label ?? (camera || value === 'camera' ? cameraLabel : lang.stock);
  const description = !value ? maximum : material && available ? size(material) : '—';

  const resize = (next: Dimensions) => {
    setDimensions(next);
    onChange(sheetFromSize(next) ?? 'custom');
  };

  const choose = (id: string) => {
    setFailure(false);

    if (id === 'custom') {
      resize(dimensions ?? limit);
    } else if (id === 'shape') {
      const selected = selectionMembers(selectionManager.getSelectedElements());

      onChange(selected.length === 1 && outlines.includes(selected[0]) ? selected[0] : 'shape');
    } else {
      onChange(options.find((sheet) => 'photo:' + sheet.id === id) ?? refs.find((el) => referenceId(el) === id));
    }
  };

  useEffect(() => {
    if (busy) return;

    setElements(stockOptions());

    const root = document.getElementById('svgcontent');

    if (!root) return;

    // The editor stays usable behind this panel. Re-read a chosen outline
    // when its geometry, layer or selection changes, without touching it.
    const observer = new MutationObserver((records) => {
      // Zoom also writes width/height on the SVG root. It doesn't resize the bed.
      if (
        records.some(
          ({ attributeName, target, type }) => target !== root || type === 'childList' || attributeName === 'viewBox',
        )
      ) {
        setElements(stockOptions());
      }
    });

    observer.observe(root, {
      attributeFilter: [
        'id',
        'class',
        'display',
        'visibility',
        'data-lock',
        'data-ref',
        'data-object-name',
        'data-group-ids',
        'data-original-layer',
        'data-clipRect',
        'style',
        'transform',
        'd',
        'points',
        'x1',
        'x2',
        'y1',
        'y2',
        'stroke-width',
        'x',
        'y',
        'width',
        'height',
        'r',
        'cx',
        'cy',
        'rx',
        'ry',
        'mask',
        'clip-path',
        'viewBox',
      ],
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [busy, canvas]);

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
    const failed = () => {
      setFailure(true);

      // Do not leave Start targeting the full bed after a failed detection.
      if (!value) onChange('camera');
    };

    request.current = controller;
    setFailure(false);
    onScanning(true);
    try {
      const { scanCamera } = await import('./cameraSource');

      if (signal.aborted) return;

      const next = await scanCamera(signal);

      if (signal.aborted) return;

      if (!next.isCurrent()) return failed();

      setScan(next);

      const parts = partSizes();
      const first = next.sheets.find((sheet) => canFit(sheet, parts, spacing, rotate));

      if (first) onChange(first);
      else failed();
    } catch {
      if (!signal.aborted) failed();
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
          {!available && (camera ? <CameraOutlined /> : <BorderOutlined />)}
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
          <strong>{title}</strong>
          <span>{description}</span>
        </div>
        <DownOutlined aria-hidden />
        <select
          aria-describedby="svg-nest-stock-hint"
          disabled={busy || scanning}
          id="svg-nest-stock"
          onChange={({ target }) => choose(target.value)}
          onFocus={() => setElements(stockOptions())}
          value={sourceId}
        >
          {!selectedSource && (
            <option disabled value={sourceId}>
              {value === 'camera' ? cameraLabel : lang.invalid_stock}
            </option>
          )}
          {sources.map((source) => (
            <option key={source.id} value={source.id}>
              {'size' in source ? source.label + ' · ' + source.size : source.label}
            </option>
          ))}
        </select>
      </div>
      {custom && dimensions && !busy && <SizeFields disabled={scanning} onChange={resize} value={dimensions} />}
      {shape && !busy && <OutlinePicker disabled={scanning} elements={outlines} onChange={onChange} value={element} />}
      {available && (overlay || (busy && report?.type === 'ready')) && <NestOverlay report={report} stock={overlay} />}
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
          {failure || stale || (camera && !available) ? (
            <span role="alert">{stale && !failure ? lang.camera_stale : lang.camera_empty}</span>
          ) : custom ? (
            <span role={available ? undefined : 'alert'}>
              {sprintf(available ? lang.custom_hint : lang.invalid_size, maximum)}
            </span>
          ) : (element && !available) || (shape && outlines.length === 0) ? (
            <span role="alert">{lang.invalid_stock}</span>
          ) : camera ? (
            lang.camera_hint
          ) : shape || element ? (
            lang.shape_hint
          ) : (
            lang.stock_hint
          )}
        </div>
      )}
    </div>
  );
};
