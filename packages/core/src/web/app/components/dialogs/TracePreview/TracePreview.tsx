import React, { useLayoutEffect, useRef, useState } from 'react';

import { MinusOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Checkbox, InputNumber, Slider, Spin, Typography } from 'antd';
import { sprintf } from 'sprintf-js';

import DraggableModal from '@core/app/widgets/DraggableModal';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { MAX_TRACE_PIXELS, type TraceOptions } from '@core/helpers/swiftray-trace';
import { applyTrace, type TraceBitmap } from '@core/helpers/swiftray-trace/bitmap';
import { DEFAULT_SPECKLE_AREA } from '@core/helpers/swiftray-trace/defaults';
import type { AlphaOutline } from '@core/helpers/swiftray-trace/oneClick';
import useI18n from '@core/helpers/useI18n';

import styles from './TracePreview.module.scss';
import { defaultOptions, useTrace } from './useTrace';

interface TracePreviewProps {
  alpha?: AlphaOutline;
  centerline?: boolean;
  onClose: () => void;
  target: TraceBitmap;
}

const TracePreview = ({ alpha, centerline = false, onClose, target }: TracePreviewProps) => {
  const { alert, beambox, global, trace_preview: t } = useI18n();
  const title = alpha ? t.alpha : centerline ? t.centerline : t.title;
  const [options, setOptions] = useState<TraceOptions>(() =>
    alpha
      ? { cutoff: 0, optimize: 0.2, smoothing: 1, speckle: DEFAULT_SPECKLE_AREA, threshold: alpha.threshold }
      : defaultOptions(target.element, centerline),
  );
  const [keep, setKeep] = useState(false);
  const [fade, setFade] = useState(!alpha);
  const [zoom, updateZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const zoomTarget = useRef({ left: 0, top: 0 });
  const drag = useRef<null | { pointer: number; x: number; y: number }>(null);
  const { canvas, error, overlay, ready, retry, setError, trace } = useTrace(target, options, alpha?.image, centerline);

  useNewShortcutsScope();

  // Capture the center before a smaller surface clamps the old scroll position.
  const setZoom = (next: number) => {
    const view = viewport.current;

    if (!view) return;

    const ratio = next / zoom;

    zoomTarget.current = {
      left: (view.scrollLeft + view.clientWidth / 2) * ratio - view.clientWidth / 2,
      top: (view.scrollTop + view.clientHeight / 2) * ratio - view.clientHeight / 2,
    };
    updateZoom(next);
  };

  useLayoutEffect(() => {
    const view = viewport.current;

    if (!view) return;

    view.scrollLeft = zoomTarget.current.left;
    view.scrollTop = zoomTarget.current.top;
  }, [zoom]);

  const apply = () => {
    if (!ready || !trace?.d) return;

    if (applyTrace(target, trace.d, ready.transform, Boolean(alpha) || keep, centerline)) onClose();
    else setError('changed');
  };

  const control = (key: Exclude<keyof TraceOptions, 'invert'>, max: number, step = 1, min = 0) => {
    const value = options[key];
    const label = centerline && key === 'optimize' ? t.centerline_simplify : t[key];
    const onChange = (next: null | number) => {
      if (next !== null && next !== value && next >= min && next <= max) {
        setOptions((current) => ({ ...current, [key]: next }));
      }
    };

    return (
      <div className={styles.control}>
        <label htmlFor={`trace-${key}`}>{label}</label>
        <InputNumber
          id={`trace-${key}`}
          max={max}
          min={min}
          onChange={onChange}
          precision={step === 1 ? 0 : undefined}
          size="small"
          step={step}
          value={value}
        />
        <Slider
          disabled={min === max}
          max={max}
          min={min}
          onChange={onChange}
          step={step}
          tooltip={{ open: false }}
          value={value}
          {...({ ariaLabelForHandle: label } as object)}
        />
      </div>
    );
  };

  const status = () => {
    if (error) {
      return (
        <Typography.Text type="danger">
          {error === 'too_large' ? sprintf(t.too_large, MAX_TRACE_PIXELS.toLocaleString()) : t[error]}
          {error === 'failed' && (
            <Button onClick={retry} size="small" type="link">
              {alert.retry}
            </Button>
          )}
        </Typography.Text>
      );
    }

    if (!trace) {
      return (
        <>
          <Spin size="small" />
          {t.pending}
        </>
      );
    }

    if (trace.d) {
      const total = centerline ? t.centerline_counts : t.counts;
      const single = centerline ? t.centerline_counts_one : t.counts_one;

      if (centerline && trace.segments === 1 && trace.contours === 1 && t.centerline_single_segment) {
        return t.centerline_single_segment;
      }

      return sprintf(trace.contours === 1 && single ? single : total, trace.contours, trace.segments);
    }

    return alpha ? t.outline_empty : centerline ? t.centerline_empty : t.empty;
  };

  return (
    <DraggableModal
      cancelText={global.cancel}
      maskClosable={false}
      okButtonProps={{ disabled: !trace?.d }}
      okText={global.apply}
      onCancel={onClose}
      onOk={apply}
      open
      scrollableContent
      title={title}
      width={alpha ? 680 : 880}
    >
      <div className={alpha ? styles.alpha : styles.layout}>
        <div className={styles.preview}>
          <div className={styles.toolbar}>
            <Checkbox checked={fade} onChange={(event) => setFade(event.target.checked)}>
              {t.fade}
            </Checkbox>
            <div className={styles.zoom}>
              <Button
                aria-label={global.editing.zoom_out}
                disabled={zoom === 1}
                icon={<MinusOutlined />}
                onClick={() => setZoom(zoom / 2)}
                size="small"
                title={global.editing.zoom_out}
              />
              <Button onClick={() => setZoom(1)} size="small" title={global.editing.reset_view} type="text">
                {zoom}×
              </Button>
              <Button
                aria-label={global.editing.zoom_in}
                disabled={zoom === 16}
                icon={<PlusOutlined />}
                onClick={() => setZoom(zoom * 2)}
                size="small"
                title={global.editing.zoom_in}
              />
            </div>
          </div>
          <div
            aria-label={title}
            className={styles.viewport}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerDown={(event) => {
              if (zoom === 1 || event.button !== 0 || event.pointerType !== 'mouse') return;

              const { currentTarget: view, pointerId } = event;

              view.setPointerCapture(pointerId);
              drag.current = {
                pointer: pointerId,
                x: view.scrollLeft + event.clientX,
                y: view.scrollTop + event.clientY,
              };
            }}
            onPointerMove={(event) => {
              if (drag.current?.pointer !== event.pointerId) return;

              event.currentTarget.scrollLeft = drag.current.x - event.clientX;
              event.currentTarget.scrollTop = drag.current.y - event.clientY;
            }}
            ref={viewport}
            role="region"
            style={{ cursor: zoom > 1 ? 'grab' : 'default' }}
            tabIndex={0}
          >
            <div className={styles.surface} style={{ height: `${zoom * 100}%`, width: `${zoom * 100}%` }}>
              {alpha ? (
                <div ref={(node) => node?.replaceChildren(alpha.canvas)} style={{ opacity: fade ? 0.35 : 1 }} />
              ) : (
                <canvas ref={canvas} style={{ opacity: fade ? 0.35 : 1 }} />
              )}
              {ready && overlay && (
                <svg aria-hidden viewBox={`0 0 ${ready.width} ${ready.height}`}>
                  <path
                    d={overlay}
                    fill="none"
                    opacity={trace ? 1 : 0.4}
                    stroke="#8717e0"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              )}
            </div>
          </div>
          <div className={styles.status} role="status">
            {status()}
            {ready && trace?.d && (
              <Typography.Text className={styles.resolution} type="secondary">
                {ready.width} × {ready.height} px
              </Typography.Text>
            )}
          </div>
        </div>
        {alpha ? (
          <Typography.Text type="secondary">
            {t.alpha_hint} {t.keep_hint}
          </Typography.Text>
        ) : (
          <div className={styles.settings}>
            {centerline && (
              <>
                <Typography.Text type="secondary">{t.centerline_description}</Typography.Text>
                <Checkbox
                  checked={Boolean(options.invert)}
                  onChange={({ target: { checked } }) => setOptions((current) => ({ ...current, invert: checked }))}
                >
                  {beambox.right_panel.object_panel.actions_panel.invert}
                </Checkbox>
              </>
            )}
            {control('cutoff', options.threshold)}
            {control('threshold', 255, 1, options.cutoff)}
            {control('speckle', 1000)}
            <Typography.Text className={styles.hint} type="secondary">
              {t.speckle_hint}
            </Typography.Text>
            {!centerline && control('smoothing', 1.334, 0.01)}
            {control('optimize', 5, 0.01)}
            <div className={styles.output}>
              <Checkbox checked={keep} onChange={(event) => setKeep(event.target.checked)}>
                {t.keep}
              </Checkbox>
              <Typography.Text className={styles.hint} type="secondary">
                {keep ? t.keep_hint : centerline ? t.centerline_replace : t.replace_hint}
              </Typography.Text>
            </div>
            <Button onClick={() => setOptions(defaultOptions(target.element, centerline))} size="small" type="link">
              {global.editing.reset}
            </Button>
          </div>
        )}
      </div>
    </DraggableModal>
  );
};

export default TracePreview;
