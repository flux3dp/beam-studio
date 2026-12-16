import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Flex } from 'antd';
import type Konva from 'konva';
import { Circle, Group, Layer, Line, Stage } from 'react-konva';
import { match } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import progressCaller from '@core/app/actions/progress-caller';
import { redoShortcut } from '@core/app/constants/menuItems';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import useKonvaCanvas from '@core/helpers/hooks/konva/useKonvaCanvas';
import { useKeyDown } from '@core/helpers/hooks/useKeyDown';
import { useMouseDown } from '@core/helpers/hooks/useMouseDown';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import calculateBase64 from '@core/helpers/image-edit-panel/calculate-base64';
import handleFinish from '@core/helpers/image-edit-panel/handle-finish';
import { preprocessByUrl } from '@core/helpers/image-edit-panel/preprocess';
import { reportImageEditError, useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';
import shortcuts from '@core/helpers/shortcuts';
import useI18n from '@core/helpers/useI18n';

import type { KonvaImageRef } from './components/KonvaImage';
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

const BrushStroke = memo(function BrushStroke({ line }: { line: LineItem }) {
  const props = brushProps(line);

  return 'radius' in props ? <Circle {...props} /> : <Line {...props} />;
});

function ImageEditPanel({ image, onClose, src }: Props): React.JSX.Element {
  const {
    beambox: { photo_edit_panel: langPhoto },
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
  const [imageSize, setImageSize] = useState({ height: 0, width: 0 });
  const [mode, setMode] = useState<Mode>('eraser');
  const [displayImage, setDisplayImage] = useState('');
  const { run } = useImageEditTask(image, src);
  // only for display percentage, not for calculation
  const [zoomScale, setZoomScale] = useState(1);
  const [fitScreenDimension, setFitScreenDimension] = useState({ scale: 1, x: 0, y: 0 });
  const divRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const maskRef = useRef<Konva.Group>(null);
  const imageRef = useRef<KonvaImageRef>(null);

  // eslint-disable-next-line hooks/exhaustive-deps
  useEffect(() => () => resetState(), []);

  // Leaving without OK throws the edits away, so ask first when there is anything to lose
  const handleClose = useCallback(() => {
    if (useImageEditPanelStore.getState().wandPreview) {
      setWandPreview(null);

      return;
    }

    if (useImageEditPanelStore.getState().history.index === 0) {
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

  const { handleWheel, handleZoom, handleZoomByScale, isDragging } = useKonvaCanvas(stageRef as any, {
    onScaleChanged: setZoomScale,
  });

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
          const filter = getMagicWandFilter(data, { tolerance, x, y });

          if (filter) addFilter(filter);
        }
      } catch (error) {
        reportImageEditError(error);
      }
    },
    [addFilter, lang.magic_wand.sample_hint, setWandPreview],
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

  const handleReset = useCallback(() => {
    const stage = stageRef.current!;

    handleZoom(fitScreenDimension.scale);
    stage.position(fitScreenDimension);
  }, [fitScreenDimension, handleZoom]);

  const handleComplete = useCallback(() => {
    if (useImageEditPanelStore.getState().wandPreview) return;

    const isLocked = () => {
      if (!image.closest('[data-lock="true"]')) return false;

      MessageCaller.openMessage({ content: layerLocked, level: MessageLevel.WARNING });

      return true;
    };

    if (isLocked()) return;

    run(
      async (isCurrent) => {
        const stage = stageRef.current;

        if (!stage || !imageRef.current?.isCached()) throw new Error('Image not ready');

        const scale = stage.scale();
        const position = stage.position();
        let url: string;

        try {
          stage.scale({ x: 1, y: 1 });
          stage.position({ x: 0, y: 0 });

          // Wait for Konva to render the original resolution before capturing the stage.
          await new Promise(requestAnimationFrame);

          if (!isCurrent()) return;

          stage.batchDraw();
          await new Promise(requestAnimationFrame);

          if (!isCurrent()) return;

          url = stage.toDataURL(imageSize);
        } finally {
          if (stageRef.current === stage) {
            stage.scale(scale);
            stage.position(position);
          }
        }

        const display = await calculateBase64(url, isShading, threshold, isFullColor);

        if (!isCurrent() || isLocked()) return;

        handleFinish(image, url, display);
        onClose();
      },
      { id: 'image-editing' },
    );
  }, [image, imageSize, isFullColor, isShading, layerLocked, onClose, run, threshold]);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const { clientHeight, clientWidth } = divRef.current!;
        const {
          blobUrl,
          originalHeight: height,
          originalWidth: width,
        } = await preprocessByUrl(src, { isFullResolution: true });
        const fullColorImage = await calculateBase64(blobUrl, true, 255, true);

        if (!active) return;

        const initScale = Math.min(
          1,
          (clientWidth - IMAGE_PADDING * 2) / width,
          (clientHeight - IMAGE_PADDING * 2) / height,
        );

        const imageX = Math.max(IMAGE_PADDING, (clientWidth - width * initScale) / 2);
        const imageY = Math.max(IMAGE_PADDING, (clientHeight - height * initScale) / 2);

        setFitScreenDimension({ scale: initScale, x: imageX, y: imageY });
        setZoomScale(initScale);

        stageRef.current!.position({ x: imageX, y: imageY });
        stageRef.current!.scale({ x: initScale, y: initScale });

        setImageSize({ height, width });
        setDisplayImage(fullColorImage);
      } catch (error) {
        if (active) {
          reportImageEditError(error);
          onClose();
        }
      } finally {
        if (active) progressCaller.popById('image-editing-init');

        active = false;
      }
    };

    progressCaller.openNonstopProgress({ id: 'image-editing-init', message: langPhoto.processing });

    const timer = setTimeout(initialize, 1000);

    // update stage dimensions according parent div
    const stage = stageRef.current;
    const observer = new ResizeObserver((elements) => {
      if (!stage) {
        return;
      }

      elements.forEach(({ contentRect: { height, width } }) => {
        stage.width(width);
        stage.height(height);
        stage.batchDraw();
      });
    });

    observer.observe(divRef.current!);

    return () => {
      clearTimeout(timer);

      if (active) progressCaller.popById('image-editing-init');

      active = false;
      observer.disconnect();
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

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
          <Sider handleComplete={handleComplete} mode={mode} onClose={handleClose} setMode={setMode} />
          <Flex className={styles['w-100']} vertical>
            <TopBar handleReset={handleReset} handleZoomByScale={handleZoomByScale} zoomScale={zoomScale} />
            <div className={styles['outer-container']}>
              <div className={styles.container} ref={divRef} style={cursorStyle}>
                <Stage
                  draggable={isDragging}
                  onMouseDown={handleMouseDown}
                  onMouseLeave={handleExitDrawing}
                  onMouseMove={handleMouseMove}
                  onMouseUp={handleExitDrawing}
                  onWheel={(event) => {
                    handleExitDrawing();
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
                      ref={imageRef}
                      src={displayImage}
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
    />
  );
}

const MemorizedImageEditPanel = memo(ImageEditPanel);

export default MemorizedImageEditPanel;
