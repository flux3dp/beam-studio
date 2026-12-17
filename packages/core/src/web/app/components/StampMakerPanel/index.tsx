import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Checkbox, Flex, Spin } from 'antd';
import type Konva from 'konva';
import { Image as CanvasImage, Layer, Rect, Stage } from 'react-konva';

import Modes, { type Mode } from '@core/app/components/common/StampPreview/Modes';
import { redoShortcut } from '@core/app/constants/menuItems';
import { useStorageStore } from '@core/app/stores/storageStore';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import { getRoleColor } from '@core/helpers/designTokens';
import useKonvaCanvas from '@core/helpers/hooks/konva/useKonvaCanvas';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';
import shortcuts from '@core/helpers/shortcuts';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import type { StampSelection } from './artwork';
import { commitStamp } from './commit';
import { physicalSize } from './components/bitmap';
import Sider from './components/Sider';
import TopBar from './components/TopBar';
import Views from './components/Views';
import styles from './index.module.scss';
import { placement, type Size } from './raster';
import { useStampMakerPanelStore } from './store';
import { useStampBitmap } from './useStampBitmap';
import { bedOverflow } from './workarea';

interface StampMakerPanelProps {
  image: SVGImageElement;
  onClose: () => void;
  selection: StampSelection;
  src: string;
}

function distance(v: number, inch: boolean) {
  return inch ? units.convertUnit(v, 'inch', 'mm', 4) : Number(v.toFixed(3));
}

function offsets(deltas: Array<[string, number]>, inch: boolean) {
  return deltas
    .filter(([, amount]) => amount > 0)
    .map(([arrow, amount]) => `${arrow} ${distance(amount, inch)}\u00A0${inch ? 'in' : 'mm'}`)
    .join(' / ');
}

function displaySize(size: null | Size | undefined, inch: boolean) {
  if (!size) return '';

  return `${distance(size.width, inch)} × ${distance(size.height, inch)}\u00A0${inch ? 'in' : 'mm'}`;
}

function StampMakerPanel({ image, onClose, selection, src }: StampMakerPanelProps) {
  const {
    stamp_maker_panel: lang,
    support: { stamp, stamp_ui },
  } = useI18n();
  const { options, redo, resetState, undo } = useStampMakerPanelStore();
  const isInch = useStorageStore((state) => state.isInch);
  const [mode, setMode] = useState<Mode>('3d');
  const [showBounds, setShowBounds] = useState(false);
  const editing = mode === 'design';
  const heading = { '3d': stamp.model, design: undefined, imprint: stamp_ui.imprint, photo: stamp.photo }[mode];
  const mm = useMemo(() => selection.mm ?? physicalSize(image), [image, selection]);
  const { busy, error, result } = useStampBitmap(src, mm, options);
  const { run } = useImageEditTask(selection.element, selection.original);
  const bitmap = result?.bitmap ?? null;
  const changes = useMemo(() => {
    if (!result) return null;

    try {
      return placement(image, result.raster);
    } catch {
      return null;
    }
  }, [image, result]);
  const outside = useMemo(() => (changes ? bedOverflow(selection.element, changes) : []), [selection, changes]);
  const outputSize = displaySize(bitmap?.mm, isInch);
  const growth =
    changes?.width && bitmap && mm
      ? `${stamp_ui.growth} ${offsets(
          [
            ['↔', (bitmap.mm.width - mm.width) / 2],
            ['↕', (bitmap.mm.height - mm.height) / 2],
          ],
          isInch,
        )}`
      : undefined;
  const warning = error
    ? stamp_ui[error]
    : result && !changes
      ? stamp_ui.failed
      : result?.raster.blank
        ? stamp_ui.blank
        : outside.length
          ? `${stamp_ui.outside} ${offsets(outside, isInch)}`
          : undefined;
  const disabled = busy || !changes || !result || result.raster.blank;
  const [zoomScale, setZoomScale] = useState(1);
  const divRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const { handleWheel, handleZoomByScale, isDragging } = useKonvaCanvas(stageRef, { onScaleChanged: setZoomScale });

  useLayoutEffect(() => {
    const threshold = Number(image.getAttribute('data-threshold'));

    resetState(
      image.getAttribute('data-shading') !== 'true' && threshold >= 1 && threshold <= 255 ? threshold : undefined,
    );

    return () => resetState();
  }, [image, resetState]);

  // Display the physical aspect ratio, including images resized differently on the two axes.
  // The editable viewport may pan and zoom without ever becoming the source of the PNG.
  const pixelsPerMm = bitmap
    ? Math.max(bitmap.pixels.width / bitmap.mm.width, bitmap.pixels.height / bitmap.mm.height)
    : 0;
  const width = (bitmap?.mm.width ?? 0) * pixelsPerMm;
  const height = (bitmap?.mm.height ?? 0) * pixelsPerMm;
  const handleResetZoom = useCallback(() => {
    const stage = stageRef.current;

    if (!stage || !width || !height) return;

    const scale = Math.max(0.01, Math.min((stage.width() - 60) / width, (stage.height() - 60) / height));

    stage.position({ x: stage.width() / 2, y: stage.height() / 2 });
    stage.scale({ x: scale, y: scale });
    stage.batchDraw();
    setZoomScale(scale);
  }, [width, height]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const container = divRef.current;

    if (!stage || !container) return;

    const fit = () => {
      stage.width(container.clientWidth);
      stage.height(container.clientHeight);
      handleResetZoom();
    };

    fit();

    const observer = new ResizeObserver(fit);

    observer.observe(container);

    return () => observer.disconnect();
  }, [handleResetZoom]);

  const handleComplete = () => {
    if (disabled || !result || options !== useStampMakerPanelStore.getState().options) return;

    void run(
      async (isCurrent) => {
        if (!isCurrent()) return;

        const url = result.bitmap.canvas.toDataURL('image/png');

        if (!url.startsWith('data:image/png')) throw new Error('Cannot encode stamp image');

        // The worker already produces an opaque grayscale PNG at full resolution.
        const attributes: Record<string, number | string> = { ...changes };

        if (options.bevelRadius > 0) attributes['data-pwm'] = 1;

        if (options.bevelRadius > 0 || !options.binary) attributes['data-shading'] = 'true';

        commitStamp(image, url, attributes, Boolean(options.cutLine), selection);
        onClose();
      },
      { id: 'stamp-maker' },
    );
  };

  useNewShortcutsScope();
  useEffect(() => {
    const subscribedShortcuts = [
      shortcuts.on(['Escape'], onClose, { isBlocking: true }),
      shortcuts.on(['Fnkey+z'], undo, { isBlocking: true }),
      shortcuts.on(redoShortcut, redo, { isBlocking: true }),
      shortcuts.on(['Fnkey-+', 'Fnkey-='], () => editing && handleZoomByScale(1.2), {
        isBlocking: true,
        splitKey: '-',
      }),
      shortcuts.on(['Fnkey+-'], () => editing && handleZoomByScale(0.8), { isBlocking: true }),
    ];

    return () => {
      subscribedShortcuts.forEach((unsubscribe) => unsubscribe());
    };
  }, [editing, undo, redo, handleZoomByScale, onClose]);

  return (
    <FullWindowPanel
      mobileTitle={lang.title}
      onClose={onClose}
      renderContents={() => (
        <>
          <Sider
            bitmap={bitmap}
            busy={busy}
            disabled={disabled}
            growth={growth}
            handleComplete={handleComplete}
            inkSize={displaySize(result?.raster.inkSize, isInch)}
            onClose={onClose}
            onView={setMode}
            originalSize={displaySize(mm, isInch)}
            outputSize={outputSize}
            warning={warning}
          />
          <Flex className={styles['w-100']} vertical>
            <TopBar
              handleReset={handleResetZoom}
              handleZoomByScale={handleZoomByScale}
              preview={heading ? { heading, size: mode === 'photo' ? '' : outputSize } : undefined}
              zoomScale={zoomScale}
            />
            <div
              aria-busy={busy}
              className={styles['outer-container']}
              data-image-stamp-preview={editing ? 'edit' : mode}
            >
              <div className={styles.viewport}>
                <div aria-hidden={!editing} className={styles.container} ref={divRef}>
                  <Stage draggable={isDragging} onWheel={handleWheel} pixelRatio={1} ref={stageRef}>
                    <Layer listening={false} pixelRatio={1}>
                      {bitmap && (
                        <CanvasImage
                          height={height}
                          image={bitmap.canvas}
                          width={width}
                          x={-width / 2}
                          y={-height / 2}
                        />
                      )}
                      {editing && bitmap && options.cutLine && (
                        <Rect
                          height={height}
                          stroke={getRoleColor('danger', 'light')}
                          strokeWidth={2 / zoomScale}
                          width={width}
                          x={-width / 2}
                          y={-height / 2}
                        />
                      )}
                      {editing && growth && showBounds && mm && (
                        <Rect
                          dash={[6 / zoomScale, 4 / zoomScale]}
                          height={mm.height * pixelsPerMm}
                          stroke={getRoleColor('focus', 'light')}
                          strokeWidth={1.5 / zoomScale}
                          width={mm.width * pixelsPerMm}
                          x={(-mm.width * pixelsPerMm) / 2}
                          y={(-mm.height * pixelsPerMm) / 2}
                        />
                      )}
                    </Layer>
                  </Stage>
                </div>
                <Views bitmap={bitmap} mode={mode} src={src} />
                {mode !== 'photo' && (busy || error) && (
                  <div className={styles.status} role="status">
                    {error ? stamp_ui[error] : <Spin delay={200} />}
                  </div>
                )}
              </div>
              {editing && bitmap && (
                <div className={styles.legend}>
                  <span>{stamp_ui.raised}</span>
                  <span>{stamp_ui.recessed}</span>
                  {options.cutLine && <span className={styles.cut}>{stamp_ui.cut_layer}</span>}
                  {growth && (
                    <Checkbox checked={showBounds} onChange={(e) => setShowBounds(e.target.checked)}>
                      {stamp_ui.original}
                    </Checkbox>
                  )}
                </div>
              )}
              <Modes
                disabled={!bitmap}
                editLabel={stamp_ui.artwork}
                imprintLabel={stamp_ui.imprint}
                mode={mode}
                onChange={setMode}
              />
            </div>
          </Flex>
        </>
      )}
      renderMobileContents={() => null}
      renderMobileFixedContent={() => null}
    />
  );
}

export default memo(StampMakerPanel);
