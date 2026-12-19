import React, { useEffect } from 'react';

import { Tooltip } from 'antd';
import { createPortal } from 'react-dom';

import { CanvasMode } from '@core/app/constants/canvasMode';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { isAtPage } from '@core/helpers/hashHelper';
import shortcuts from '@core/helpers/shortcuts';
import { getSVGCanvas } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';

import type { Mark } from './geometry';
import { formatLength, measure } from './geometry';
import styles from './index.module.scss';
import { useMeasurement } from './useMeasurement';

const marker = (mark: Mark, screen: DOMMatrix) => {
  const { x, y } = screen.transformPoint(mark);

  return (
    <g transform={`translate(${x} ${y})`}>
      {mark.kind !== 'free' && <circle fill="none" r="7" stroke="currentColor" strokeWidth="2" />}
      <circle fill="currentColor" r="3" stroke="white" strokeWidth="1.5" />
    </g>
  );
};

function Overlay({ viewport }: { viewport: HTMLElement }) {
  const t = useI18n().measure_tool;
  const inch = useStorageStore((state) => state.isInch);
  const reading = useMeasurement(viewport);
  const start = reading?.start;
  const end = reading?.mark;
  const contour = reading?.contour;
  const values = start && end && measure(start, end, inch);
  const from = start && reading?.screen.transformPoint(start);
  const to = end && reading?.screen.transformPoint(end);

  return createPortal(
    <div className={styles.overlay} id="measure-overlay">
      {reading && end && to && (
        <svg aria-hidden="true" height="100%" width="100%">
          {contour && (
            <path
              d={contour.pathData}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              transform={reading.screen.toString()}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {from && start && (
            <>
              <line stroke="white" strokeWidth="4" x1={from.x} x2={to.x} y1={from.y} y2={to.y} />
              <line stroke="currentColor" strokeWidth="2" x1={from.x} x2={to.x} y1={from.y} y2={to.y} />
              {marker(start, reading.screen)}
            </>
          )}
          {(start || end.kind !== 'free') && marker(end, reading.screen)}
        </svg>
      )}
      <div className={styles.readout} data-lower={to && to.y < 108 ? true : undefined}>
        {values && start && end ? (
          <>
            <strong>
              {t.distance} {values.distance}
            </strong>
            <span>
              {t[start.kind]} → {t[end.kind]}
            </span>
            <span>ΔX {values.dx}</span>
            <span>ΔY {values.dy}</span>
            <span>∠ {values.angle}</span>
          </>
        ) : (
          <>
            {end && end.kind !== 'free' && <strong>{t[end.kind]}</strong>}
            {contour && (
              <span>
                {contour.closed ? t.perimeter : t.length}{' '}
                {formatLength(contour.data?.perimeter ?? contour.length, inch)}
              </span>
            )}
            {!contour && (!end || end.kind === 'free') && <span>{t.hint}</span>}
          </>
        )}
      </div>
    </div>,
    viewport,
  );
}

// Only temporarily replace the idle selection tool. In particular R must not
// finish a Pen draft, text edit, warp, or a mouse gesture already under way.
const toggle = () => {
  const { mode, mouseMode } = useCanvasStore.getState();

  if (mouseMode === 'measure') {
    useCanvasStore.setState({ mouseMode: 'select' });

    return;
  }

  if (mode !== CanvasMode.Draw || mouseMode !== 'select' || !document.getElementById('svgcontent')) return;

  if (!getSVGCanvas().getStarted()) useCanvasStore.setState({ mouseMode: 'measure' });
};

function MeasureTool() {
  const t = useI18n().measure_tool;
  const mode = useCanvasStore((state) => state.mode);
  const mouseMode = useCanvasStore((state) => state.mouseMode);
  const active = mouseMode === 'measure';
  const mobile = useIsMobile();
  const visible = !mobile && mode === CanvasMode.Draw;
  const viewport = active ? document.getElementById('workarea-container') : null;

  useEffect(() => {
    if (!visible) return;

    const off = shortcuts.on(
      ['r'],
      (event) => {
        if (event.repeat || event.isComposing || (document.activeElement as HTMLElement)?.isContentEditable) return;

        if (isAtPage('editor')) toggle();
      },
      { isPreventDefault: false },
    );

    return () => {
      off();

      if (useCanvasStore.getState().mouseMode === 'measure') useCanvasStore.setState({ mouseMode: 'select' });
    };
  }, [visible]);

  useEffect(() => {
    if (!active || !visible) return;

    const exit = shortcuts.on(['Escape'], toggle, { isBlocking: true });
    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
    const blockEdits = shortcuts.on(
      ['Delete', 'Backspace', ...arrows, ...arrows.map((key) => `Shift+${key}`)],
      (event) => event.preventDefault(),
      { isBlocking: true },
    );

    return () => {
      blockEdits();
      exit();
    };
  }, [active, visible]);

  if (!visible) return null;

  return (
    <>
      <Tooltip title={`${t.title} (R)`}>
        <button
          aria-keyshortcuts="R"
          aria-label={t.title}
          aria-pressed={active}
          className={styles.toggle}
          disabled={!active && mouseMode !== 'select'}
          id="canvas-measure"
          onClick={toggle}
          type="button"
        >
          <svg
            aria-hidden="true"
            fill="none"
            height="20"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
            viewBox="0 0 24 24"
            width="20"
          >
            <g transform="rotate(-45 12 12)">
              <rect height="9" rx="1.5" width="21" x="1.5" y="7.5" />
              <path d="M6 8v3m4-3v2m4-2v3m4-3v2" />
            </g>
          </svg>
        </button>
      </Tooltip>
      <span aria-hidden="true" className={styles.divider} />
      {viewport && <Overlay viewport={viewport} />}
    </>
  );
}

export default MeasureTool;
