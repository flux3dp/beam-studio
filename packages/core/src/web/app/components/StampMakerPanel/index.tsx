import type { MutableRefObject } from 'react';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Flex } from 'antd';
import type Konva from 'konva';
import { Layer, Stage } from 'react-konva';

import progressCaller from '@core/app/actions/progress-caller';
import Modes, { type Mode } from '@core/app/components/common/StampPreview/Modes';
import { redoShortcut } from '@core/app/constants/menuItems';
import { useStorageStore } from '@core/app/stores/storageStore';
import FullWindowPanel from '@core/app/widgets/FullWindowPanel/FullWindowPanel';
import useKonvaCanvas from '@core/helpers/hooks/konva/useKonvaCanvas';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import calculateBase64 from '@core/helpers/image-edit-panel/calculate-base64';
import handleFinish from '@core/helpers/image-edit-panel/handle-finish';
import { preprocessByUrl } from '@core/helpers/image-edit-panel/preprocess';
import { reportImageEditError, useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';
import shortcuts from '@core/helpers/shortcuts';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import { type BitmapFace, physicalSize } from './components/bitmap';
import type { KonvaImageRef } from './components/KonvaImage';
import KonvaImage from './components/KonvaImage';
import Sider from './components/Sider';
import TopBar from './components/TopBar';
import Views from './components/Views';
import styles from './index.module.scss';
import { useStampMakerPanelStore } from './store';

interface Props {
  image: SVGImageElement;
  onClose: () => void;
  src: string;
}

const IMAGE_PADDING = 30;

function UnmemorizedStampMakerPanel({ image, onClose, src }: Props): React.JSX.Element {
  const {
    beambox: { photo_edit_panel: langPhoto },
    stamp_maker_panel: lang,
    support: { image_stamp, stamp },
  } = useI18n();
  const { filters, horizontalFlip, lastBevelRadiusFilter, redo, resetState, undo } = useStampMakerPanelStore();
  const { isShading, threshold } = useMemo(
    () => ({
      isShading: image.getAttribute('data-shading') === 'true',
      threshold: Number.parseInt(image.getAttribute('data-threshold')! || '128', 10),
    }),
    [image],
  );
  const [imageSize, setImageSize] = useState({ height: 0, width: 0 });
  const [displayImage, setDisplayImage] = useState('');
  const [mode, setMode] = useState<Mode>('design');
  const [face, setFace] = useState<BitmapFace | null>(null);
  const isInch = useStorageStore((state) => state.isInch);
  const mm = useMemo(() => physicalSize(image), [image]);
  const bitmap = useMemo(
    () => (face && mm && imageSize.width > 0 && imageSize.height > 0 ? { face, mm, pixels: imageSize } : null),
    [face, imageSize, mm],
  );
  const editing = mode === 'design';
  const format = (value: number) => (isInch ? units.convertUnit(value, 'inch', 'mm', 2) : value.toFixed(1));
  const size = mm ? `${format(mm.width)} × ${format(mm.height)}\u00A0${isInch ? 'in' : 'mm'}` : '';
  const heading = { '3d': stamp.model, design: undefined, imprint: stamp.ink, photo: stamp.photo }[mode];
  const { run } = useImageEditTask(image, src);
  // only for display percentage, not for calculation
  const [zoomScale, setZoomScale] = useState(1);
  const [fitScreenDimension, setFitScreenDimension] = useState({ scale: 1, x: 0, y: 0 });
  const divRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const layerRef = useRef<Konva.Layer>(null);
  const imageRef = useRef<KonvaImageRef>(null);
  const { handleWheel, handleZoom, handleZoomByScale, isDragging } = useKonvaCanvas(
    stageRef as MutableRefObject<Konva.Stage>,
    { onScaleChanged: setZoomScale },
  );

  const handleResetZoom = useCallback(() => {
    const stage = stageRef.current!;

    handleZoom(fitScreenDimension.scale);
    stage.position(fitScreenDimension);
  }, [fitScreenDimension, handleZoom]);

  const handleComplete = useCallback(() => {
    run(
      async (isCurrent) => {
        const stage = stageRef.current;

        if (!stage || !imageRef.current?.isCached()) throw new Error('Image not ready');

        stage.scale({ x: 1, y: 1 });
        stage.position({ x: 0, y: 0 });

        // Wait for Konva to render the original resolution before capturing the stage.
        await new Promise(requestAnimationFrame);

        if (!isCurrent()) return;

        stage.batchDraw();
        await new Promise(requestAnimationFrame);

        if (!isCurrent()) return;

        const url = stage.toDataURL(imageSize);
        const display = await calculateBase64(url, true, threshold, true);

        if (!isCurrent()) return;

        // Keep bevel output shaded with PWM.
        const changes: Record<string, number | string> = lastBevelRadiusFilter
          ? { 'data-pwm': 1, 'data-shading': 'true' }
          : {};

        handleFinish(image, url, display, changes);
        onClose();
      },
      { id: 'stamp-maker' },
    );
  }, [image, imageSize, lastBevelRadiusFilter, onClose, run, threshold]);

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
        const originalImage = await calculateBase64(blobUrl, isShading, threshold, false);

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
        setDisplayImage(originalImage);
      } catch (error) {
        if (active) {
          reportImageEditError(error);
          onClose();
        }
      } finally {
        if (active) progressCaller.popById('stamp-maker-init');

        active = false;
      }
    };

    progressCaller.openNonstopProgress({ id: 'stamp-maker-init', message: langPhoto.processing });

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

      if (active) progressCaller.popById('stamp-maker-init');

      active = false;
      observer.disconnect();
      resetState();
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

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
          <Sider handleComplete={handleComplete} onClose={onClose} />
          <Flex className={styles['w-100']} vertical>
            <TopBar
              handleReset={handleResetZoom}
              handleZoomByScale={handleZoomByScale}
              preview={heading ? { heading, size: mode === 'photo' ? '' : size } : undefined}
              zoomScale={zoomScale}
            />
            <div className={styles['outer-container']} data-image-stamp-preview={editing ? 'edit' : mode}>
              <div className={styles.viewport}>
                <div aria-hidden={!editing} className={styles.container} ref={divRef}>
                  <Stage draggable={isDragging} onWheel={handleWheel} pixelRatio={1} ref={stageRef}>
                    <Layer pixelRatio={1} ref={layerRef}>
                      <KonvaImage
                        filters={filters}
                        horizontalFlip={horizontalFlip}
                        onSurfaceChange={setFace}
                        ref={imageRef}
                        src={displayImage}
                      />
                    </Layer>
                  </Stage>
                </div>
                <Views bitmap={bitmap} mode={mode} src={src} />
              </div>
              <Modes disabled={!bitmap} editLabel={image_stamp.edit} mode={mode} onChange={setMode} />
            </div>
          </Flex>
        </>
      )}
      renderMobileContents={() => null}
      renderMobileFixedContent={() => null}
    />
  );
}

const StampMakerPanel = memo(UnmemorizedStampMakerPanel);

export default StampMakerPanel;
