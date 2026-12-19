import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Flex, Spin } from 'antd';
import type Konva from 'konva';
import { Circle, Group, Layer, Line, Stage } from 'react-konva';
import { match } from 'ts-pattern';
import useImage from 'use-image';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { redoShortcut } from '@core/app/constants/menuItems';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import useKonvaCanvas from '@core/helpers/hooks/konva/useKonvaCanvas';
import { useKeyDown } from '@core/helpers/hooks/useKeyDown';
import { useMouseDown } from '@core/helpers/hooks/useMouseDown';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { encodeCanvas } from '@core/helpers/image-edit-panel/encodeCanvas';
import handleFinish from '@core/helpers/image-edit-panel/handle-finish';
import { reportImageEditError, useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import KonvaImage from './components/KonvaImage';
import type { Mode } from './components/Sider';
import Sider from './components/Sider';
import TopBar from './components/TopBar';
import WandOverlay from './components/WandOverlay';
import styles from './index.module.scss';
import type { LineItem } from './store';
import { getBrushSize, useImageEditPanelStore } from './store';
import { brushProps, readWandSource, strokeChangesImage } from './utils/brushMask';
import { generateCursorSvg } from './utils/generateCursorSvg';
import { getMagicWandFilter, sampleWand } from './utils/getMagicWandFilter';

interface Props {
  image: SVGImageElement;
  onClose: () => void;
  src: string;
}

const IMAGE_PADDING = 30;

const hasImageEdits = () => {
  const { cornerRadius, currentLine, history } = useImageEditPanelStore.getState();

  // The radius and an in-progress brush stroke affect the visible image
  // before the input blurs or pointer release records an undo step.
  return history.index > 0 || cornerRadius !== 0 || currentLine !== null;
};

const BrushStroke = memo(function BrushStroke({ line }: { line: LineItem }) {
  const props = brushProps(line);

  return 'radius' in props ? <Circle {...props} /> : <Line {...props} />;
});

function ImageEditPanel({ image, onClose, src }: Props): React.JSX.Element {
  const {
    image_edit_panel: lang,
    object_list: { layer_locked: layerLocked },
  } = useI18n();

  const {
    addFilter,
    brushMode,
    cornerRadius,
    currentLine,
    filters,
    lineFinish,
    lineMove,
    lines,
    lineStart,
    redo,
    resetState,
    setWandPreview,
    shapeMask,
    undo,
    wandPreview,
  } = useImageEditPanelStore();
  const brushSize = useImageEditPanelStore(getBrushSize);

  const { isFullColor, isShading, threshold } = useMemo(
    () => ({
      isFullColor: image.getAttribute('data-fullcolor') === '1',
      isShading: image.getAttribute('data-shading') === 'true',
      threshold: Number.parseInt(image.getAttribute('data-threshold')!, 10),
    }),
    [image],
  );
  // Use the same decoded original for fit, masking and capture. No full-size PNG round trip.
  const [displayImage, imageStatus] = useImage(src, 'anonymous');
  const imageSize = useMemo(
    () => ({ height: displayImage?.naturalHeight ?? 0, width: displayImage?.naturalWidth ?? 0 }),
    [displayImage],
  );
  const [mode, setMode] = useState<Mode>('eraser');
  const { run } = useImageEditTask(image, src);
  // only for display percentage, not for calculation
  const [zoomScale, setZoomScale] = useState(1);
  const divRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const fitted = useRef(true);
  const maskRef = useRef<Konva.Group>(null);
  const imageRef = useRef<Konva.Image>(null);

  // eslint-disable-next-line hooks/exhaustive-deps
  useEffect(() => () => resetState(), []);

  // Leaving without OK throws the edits away, so ask first when there is anything to lose
  const handleClose = useCallback(() => {
    if (useImageEditPanelStore.getState().wandPreview) {
      setWandPreview(null);

      return;
    }

    if (!hasImageEdits()) {
      onClose();

      return;
    }

    alertCaller.popUp({
      buttonLabels: [lang.discard, lang.keep_editing],
      callbacks: [onClose, () => {}],
      id: 'image-edit-panel-discard',
      message: lang.discard_confirm,
      // Esc keeps editing
      onClose: () => {},
      primaryButtonIndex: 1,
    });
  }, [lang, onClose, setWandPreview]);

  const onScaleChanged = useCallback((scale: number) => {
    fitted.current = false;
    setZoomScale(scale);
  }, []);
  const { handleWheel, handleZoomByScale, isDragging } = useKonvaCanvas(stageRef as any, { onScaleChanged });

  const handleExitDrawing = useCallback(() => {
    // A quick click can finish before the stage has re-rendered the first point.
    const stroke = useImageEditPanelStore.getState().currentLine;

    if (!stroke) return;

    try {
      const mask = maskRef.current;
      const source = imageRef.current;

      const changed =
        mask && source?.isCached() && strokeChangesImage(mask, source._getCachedSceneCanvas()._canvas, stroke);

      lineFinish(Boolean(changed));
    } catch (error) {
      lineFinish(false);
      reportImageEditError(error);
    }
  }, [lineFinish]);

  useKeyDown({
    keyDown: handleExitDrawing,
    predicate: useCallback(({ key }) => key === ' ', []),
  });

  useMouseDown({
    mouseDown: handleExitDrawing,
    predicate: useCallback(({ button }) => button === 1, []),
  });

  const cursorStyle = useMemo(() => {
    return match({ isDragging, mode })
      .with({ isDragging: true }, () => ({ cursor: 'grabbing' }))
      .with({ mode: 'eraser' }, () => ({
        cursor: `url('data:image/svg+xml;utf8,${generateCursorSvg(brushSize, brushMode === 'restore')}') ${brushSize / 2} ${
          brushSize / 2
        }, auto`,
      }))
      .with({ mode: 'magicWand' }, () => ({ cursor: `url('core-img/image-edit-panel/magic-wand.svg') 7 7, auto` }))
      .otherwise(() => {
        return { cursor: 'default' };
      });
  }, [isDragging, mode, brushSize, brushMode]);

  const getPointerPositionFromStage = useCallback((stage: Konva.Stage) => {
    const scale = stage.scaleX();
    const { x, y } = stage.getPointerPosition()!;
    const { x: stageX, y: stageY } = stage.position();

    return { x: (x - stageX) / scale, y: (y - stageY) / scale };
  }, []);

  const handleWand = useCallback(
    (x: number, y: number) => {
      const source = imageRef.current;
      const mask = maskRef.current;
      const { tolerance, wandPreview: preview } = useImageEditPanelStore.getState();

      if (!source?.isCached() || !mask) return;

      try {
        const data = preview?.selection?.source ?? readWandSource(mask, source._getCachedSceneCanvas()._canvas);

        if (preview) {
          if (preview.selection && preview.selection.tolerance !== tolerance) return;

          const next = sampleWand(data, { x, y }, tolerance, preview);

          if (next) setWandPreview(next);
          else MessageCaller.openMessage({ content: lang.magic_wand.sample_hint, level: MessageLevel.WARNING });
        } else {
          const filter = getMagicWandFilter(data, { tolerance, x, y }, () =>
            MessageCaller.openMessage({ content: lang.magic_wand.empty_warning, level: MessageLevel.WARNING }),
          );

          if (filter) addFilter(filter);
        }
      } catch (error) {
        reportImageEditError(error);
      }
    },
    [addFilter, lang.magic_wand.sample_hint, lang.magic_wand.empty_warning, setWandPreview],
  );

  const handleMouseDown = useCallback(
    ({ evt, target }: Konva.KonvaEventObject<MouseEvent>) => {
      const stage = target.getStage();

      if (isDragging || evt.button !== 0 || !stage) {
        return;
      }

      const scale = stage.scaleX();
      const { x, y } = getPointerPositionFromStage(stage);

      if (mode === 'eraser') {
        if (!imageRef.current?.isCached()) return;

        lineStart({ points: [x, y, x, y], strokeWidth: brushSize / scale });
      } else if (mode === 'magicWand') {
        handleWand(x, y);
      }
    },
    [lineStart, isDragging, getPointerPositionFromStage, mode, brushSize, handleWand],
  );

  const handleMouseMove = useCallback(
    ({ target }: Konva.KonvaEventObject<MouseEvent>) => {
      if (isDragging || !useImageEditPanelStore.getState().currentLine) {
        return;
      }

      const { x, y } = getPointerPositionFromStage(target.getStage()!);

      lineMove(x, y);
    },
    [isDragging, getPointerPositionFromStage, lineMove],
  );

  const handleComplete = useCallback(() => {
    if (useImageEditPanelStore.getState().wandPreview) return;

    const isLocked = () => {
      if (!image.closest('[data-lock="true"]')) return false;

      MessageCaller.openMessage({ content: layerLocked, level: MessageLevel.WARNING });

      return true;
    };

    if (isLocked() || !displayImage) return;

    // Avoid re-encoding and detaching a shared instance after Undo All.
    if (!hasImageEdits()) {
      onClose();

      return;
    }

    run(
      async (isCurrent) => {
        const stage = stageRef.current;

        if (!stage || !imageRef.current?.isCached()) throw new Error('Image not ready');

        const scale = stage.scale();
        const position = stage.position();
        const wasFitted = fitted.current;
        let canvas: HTMLCanvasElement;

        try {
          // A resize while Konva prepares the original pixels must not
          // reapply the viewport's display scale to the saved bitmap.
          fitted.current = false;
          stage.scale({ x: 1, y: 1 });
          stage.position({ x: 0, y: 0 });

          // Wait for Konva to render the original resolution before capturing the stage.
          await new Promise(requestAnimationFrame);

          if (!isCurrent()) return;

          stage.batchDraw();
          await new Promise(requestAnimationFrame);

          if (!isCurrent()) return;

          if (shapeMask) {
            const { applyShapeMask } = await import('./shapeMask/commit');
            const valid = () => isCurrent() && !isLocked() && useImageEditPanelStore.getState().shapeMask === shapeMask;

            if (valid() && (await applyShapeMask(shapeMask, valid, stage.toCanvas(imageSize)))) onClose();

            return;
          }

          canvas = stage.toCanvas(imageSize);
        } finally {
          if (stageRef.current === stage) {
            fitted.current = wasFitted;
            stage.scale(scale);
            stage.position(position);
          }
        }

        const { display, original } = await encodeCanvas(canvas, isShading, threshold, isFullColor);

        if (!isCurrent() || isLocked()) return;

        handleFinish(image, original, display);
        onClose();
      },
      { id: 'image-editing' },
    );
  }, [displayImage, image, imageSize, isFullColor, isShading, layerLocked, onClose, run, shapeMask, threshold]);

  useEffect(() => {
    if (imageStatus === 'failed') {
      reportImageEditError(new Error('Could not decode image'));
      onClose();
    }
  }, [imageStatus, onClose]);

  const fitStage = useCallback(
    (stage: Konva.Stage, clientWidth: number, clientHeight: number) => {
      const { height, width } = imageSize;

      if (!width || !height) return;

      const scale = Math.min(
        1,
        Math.max(1, clientWidth - IMAGE_PADDING * 2) / width,
        Math.max(1, clientHeight - IMAGE_PADDING * 2) / height,
      );
      const x = Math.max(IMAGE_PADDING, (clientWidth - width * scale) / 2);
      const y = Math.max(IMAGE_PADDING, (clientHeight - height * scale) / 2);

      setZoomScale(scale);
      stage.position({ x, y });
      stage.scale({ x: scale, y: scale });
    },
    [imageSize],
  );

  const handleReset = useCallback(() => {
    const stage = stageRef.current;
    const host = divRef.current;

    fitted.current = true;

    if (stage && host) fitStage(stage, host.clientWidth, host.clientHeight);
  }, [fitStage]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const host = divRef.current;

    if (!host || !stage) return;

    let width = -1;
    let height = -1;
    const resize = () => {
      const { clientHeight, clientWidth } = host;

      if (width === clientWidth && height === clientHeight) return;

      width = clientWidth;
      height = clientHeight;
      stage.size({ height, width });

      if (fitted.current) fitStage(stage, width, height);

      stage.batchDraw();
    };
    const observer = new ResizeObserver(resize);

    resize();
    observer.observe(host);

    return () => observer.disconnect();
  }, [fitStage]);

  useNewShortcutsScope();
  useEffect(() => {
    const subscribedShortcuts = [
      shortcuts.on(['Escape'], handleClose, { isBlocking: true }),
      shortcuts.on(['Fnkey+z'], undo, { isBlocking: true }),
      shortcuts.on(redoShortcut, redo, { isBlocking: true }),
      shortcuts.on(['Fnkey-+', 'Fnkey-='], () => handleZoomByScale(1.2), { isBlocking: true, splitKey: '-' }),
      shortcuts.on(['Fnkey+-'], () => handleZoomByScale(0.8), { isBlocking: true }),
    ];

    return () => {
      subscribedShortcuts.forEach((unsubscribe) => unsubscribe());
    };
  }, [undo, redo, handleZoomByScale, handleClose]);

  const displayCornerRadius = useMemo(() => {
    const base = Math.min(imageSize.width / 2, imageSize.height / 2);

    return Math.round((cornerRadius / 100) * base);
  }, [cornerRadius, imageSize]);

  return (
    <FullWindowPanel
      mobileTitle={lang.title}
      onClose={handleClose}
      renderContents={() => (
        <>
          <Sider handleComplete={handleComplete} image={image} mode={mode} onClose={handleClose} setMode={setMode} />
          <Flex className={styles['w-100']} vertical>
            <TopBar handleReset={handleReset} handleZoomByScale={handleZoomByScale} zoomScale={zoomScale} />
            <div className={styles['outer-container']}>
              <div className={styles.container} ref={divRef} style={cursorStyle}>
                {imageStatus === 'loading' && (
                  <Spin delay={300} style={{ left: '50%', position: 'absolute', top: '50%' }} />
                )}
                <Stage
                  draggable={isDragging}
                  onDragStart={() => {
                    fitted.current = false;
                  }}
                  onMouseDown={handleMouseDown}
                  onMouseLeave={handleExitDrawing}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleExitDrawing}
                  onWheel={(event) => {
                    handleExitDrawing();
                    fitted.current = false;
                    handleWheel(event);
                  }}
                  pixelRatio={1}
                  ref={stageRef}
                >
                  <Layer pixelRatio={1}>
                    <Group listening={false} ref={maskRef}>
                      {lines.map((line, i) => (
                        <BrushStroke key={`line-${i}`} line={line} />
                      ))}
                    </Group>
                    {currentLine && <BrushStroke line={currentLine} />}
                    <KonvaImage
                      cornerRadius={displayCornerRadius}
                      filters={filters}
                      image={displayImage}
                      ref={imageRef}
                      shapeMask={shapeMask}
                    />
                  </Layer>
                  {wandPreview && <WandOverlay {...wandPreview} />}
                </Stage>
              </div>
            </div>
          </Flex>
        </>
      )}
      renderMobileContents={() => null}
      renderMobileFixedContent={() => null}
      trapFocus
    />
  );
}

const MemorizedImageEditPanel = memo(ImageEditPanel);

export default MemorizedImageEditPanel;
