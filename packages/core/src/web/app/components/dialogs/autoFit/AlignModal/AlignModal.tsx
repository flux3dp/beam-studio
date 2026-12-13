import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button, Modal, Spin } from 'antd';
import classNames from 'classnames';
import type Konva from 'konva';
import { Image as KonvaBgImage, Layer, Path, Stage } from 'react-konva';
import useImage from 'use-image';

import constant from '@core/app/actions/beambox/constant';
import ZoomBlock from '@core/app/components/common/ZoomBlock';
import { getRotationAngle } from '@core/app/svgedit/transform/rotation';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import useKonvaCanvas from '@core/helpers/hooks/konva/useKonvaCanvas';
import useI18n from '@core/helpers/useI18n';
import type { AutoFitContour } from '@core/interfaces/IAutoFit';

import OpacitySlider from '../AutoFitPanel/OpacitySlider';

import styles from './AlignModal.module.scss';
import Controls from './Controls';
import controlStyles from './Controls.module.scss';
import type { ImageDimension } from './dimension';
import { getArtworkCanvas } from './getArtworkCanvas';
import KonvaImage from './KonvaImage';

interface Props {
  contour: AutoFitContour;
  element: SVGElement;
  imageUrl: string;
  onApply: (initDimension: ImageDimension, imageDimension: ImageDimension) => Promise<void> | void;
  onClose?: () => void;
}

const AlignModal = ({ contour, element, imageUrl, onApply, onClose }: Props): React.JSX.Element => {
  const lang = useI18n();
  const { auto_fit: t, global: tGlobal } = lang;
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const layerRef = useRef<Konva.Layer>(null);
  const imageRef = useRef<Konva.Image>(null);
  // for display konva stage scale
  const [zoomScale, setZoomScale] = useState(1);
  const [isMouseOnImage, setIsMouseOnImage] = useState(false);
  const [bgImage, bgStatus] = useImage(imageUrl);
  const [bgOpacity, setBgOpacity] = useState(0.5);
  const { dpmm } = constant;

  // Fix stage size when container size changed
  useEffect(() => {
    const observer = new ResizeObserver((elements) => {
      const stage = stageRef.current;

      if (!stage) {
        return;
      }

      elements.forEach(({ contentRect: { height, width } }) => {
        stage.width(width);
        stage.height(height);
        stage.batchDraw();
      });
    });

    observer.observe(containerRef.current!);

    return () => {
      observer.disconnect();
    };
  }, []);

  const zoomToFitContour = useCallback(() => {
    const stage = stageRef.current;

    if (!stage) {
      return;
    }

    let stageWidth = stage.width();
    let stageHeight = stage.height();

    if (!stageWidth || !stageHeight) {
      stageWidth = containerRef.current?.clientWidth || 0;
      stageHeight = containerRef.current?.clientHeight || 0;
    }

    if (!stageWidth || !stageHeight) {
      return;
    }

    const { bbox } = contour;
    const [, , width, height] = bbox;
    const scale = Math.min(stageWidth / width, stageHeight / height) * 0.8;

    stage.position({ x: (stageWidth - width * scale) / 2, y: (stageHeight - height * scale) / 2 });
    stage.scale({ x: scale, y: scale });
    stage.batchDraw();
  }, [contour]);

  useEffect(() => zoomToFitContour(), [zoomToFitContour]);

  const { handleWheel, handleZoom, isDragging } = useKonvaCanvas(stageRef, {
    onScaleChanged: setZoomScale,
  });

  const { elemAngle, elemBBox } = useMemo(() => {
    const bbox = getBBox(element as SVGElement);
    const angle = getRotationAngle(element);

    return { elemAngle: angle, elemBBox: bbox };
  }, [element]);
  const [preview, setPreview] = useState<{ canvas: HTMLCanvasElement | null; element: SVGElement }>();
  const artwork = preview?.element === element ? preview.canvas : undefined;
  const failed = artwork === null || bgStatus === 'failed' || !imageUrl || !element.isConnected;
  const ready = Boolean(!failed && artwork && bgImage && bgStatus === 'loaded');

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      try {
        const canvas = await getArtworkCanvas(element, elemBBox);

        if (!cancelled) setPreview({ canvas, element });
      } catch {
        if (!cancelled) setPreview({ canvas: null, element });
      }
    };

    setPreview(undefined);
    void render();

    return () => {
      cancelled = true;
    };
  }, [element, elemBBox]);

  const initDimension = useMemo(() => {
    const { bbox, center } = contour;
    const [centerX, centerY] = center;
    const [bboxX, bboxY, contourWidth, contourHeight] = bbox;
    // konva dimension, origin at top-left of bbox
    const konvaCx = centerX - bboxX;
    const konvaCy = centerY - bboxY;
    const { height: elemH, width: elemW } = elemBBox;
    const scale = Math.min(contourWidth / elemW, contourHeight / elemH) * 0.8;
    const width = elemW * scale;
    const height = elemH * scale;
    const rad = (elemAngle * Math.PI) / 180;
    const x = konvaCx - (width / 2) * Math.cos(rad) + (height / 2) * Math.sin(rad);
    const y = konvaCy - (height / 2) * Math.cos(rad) - (width / 2) * Math.sin(rad);

    return { height, rotation: elemAngle, width, x, y };
  }, [contour, elemBBox, elemAngle]);
  // recording image dimension of konva
  const [imageDimension, setImageDimension] = useState(initDimension);

  useEffect(() => setImageDimension(initDimension), [initDimension]);

  // background contour path
  const pathD = useMemo(() => {
    const { bbox, contour: contourPoints } = contour;

    return contourPoints
      .map(([x, y], k) => {
        const pointStr = `${x - bbox[0]},${y - bbox[1]}`;

        if (k === 0) {
          return `M${pointStr}`;
        }

        if (k === contourPoints.length - 1) {
          return `${pointStr} z`;
        }

        return `${pointStr}`;
      })
      .join(' L');
  }, [contour]);

  const pending = useRef(false);
  const [applying, setApplying] = useState(false);
  const [applyFailed, setApplyFailed] = useState(false);

  const handleApply = async () => {
    if (!ready || pending.current) return;

    if (!element.isConnected) {
      setPreview({ canvas: null, element });

      return;
    }

    pending.current = true;
    setApplying(true);
    setApplyFailed(false);
    try {
      const result = onApply(initDimension, imageDimension);

      if (result) await result;
    } catch (error) {
      console.error(error);
      pending.current = false;
      setApplying(false);
      setApplyFailed(true);

      return;
    }
    onClose?.();
  };

  return (
    <Modal
      centered
      closable={!applying}
      footer={
        <div className={styles.footer}>
          {applyFailed && <div role="alert">{lang.beambox.right_panel.object_panel.shape_transform.failed}</div>}
          <Button disabled={applying} onClick={onClose}>
            {tGlobal.back}
          </Button>
          <Button disabled={!ready || applying} loading={applying} onClick={handleApply} type="primary">
            {tGlobal.apply}
          </Button>
        </div>
      }
      keyboard={!applying}
      maskClosable={false}
      onCancel={() => {
        if (!pending.current) onClose?.();
      }}
      open
      title={t.title}
      width={700}
    >
      <div className={styles.container}>
        {ready ? (
          <Controls
            contour={contour}
            dimension={imageDimension}
            imageRef={imageRef}
            initDimension={initDimension}
            setDimension={setImageDimension}
          />
        ) : (
          <div className={controlStyles.container}>
            {failed ? <div role="alert">{lang.beambox.ai_generate.upload.read_failed}</div> : <Spin />}
          </div>
        )}
        <div
          className={classNames(styles.canvas, {
            [styles.dragging]: isDragging,
            [styles.move]: isMouseOnImage,
          })}
        >
          <div className={styles['konva-container']} ref={containerRef}>
            <Stage draggable={isDragging} onWheel={handleWheel} ref={stageRef}>
              <Layer ref={layerRef}>
                <Path data={pathD} fill="#ffffff" />
                {bgImage && (
                  <KonvaBgImage
                    image={bgImage}
                    listening={false}
                    opacity={bgOpacity}
                    x={-contour.bbox[0]}
                    y={-contour.bbox[1]}
                  />
                )}
                <Path data={pathD} stroke="#9babba" />
                {artwork && (
                  <KonvaImage
                    image={artwork}
                    initDimension={initDimension}
                    isDragging={isDragging}
                    onChange={(newDimension) => setImageDimension((cur) => ({ ...cur, ...newDimension }))}
                    onMouseEnter={() => setIsMouseOnImage(true)}
                    onMouseLeave={() => setIsMouseOnImage(false)}
                    ref={imageRef}
                  />
                )}
              </Layer>
            </Stage>
          </div>
          <ZoomBlock
            className={styles.zoom}
            getZoom={() => zoomScale * dpmm}
            resetView={zoomToFitContour}
            setZoom={(val) => handleZoom(val / dpmm)}
          />
          <OpacitySlider setValue={setBgOpacity} value={bgOpacity} />
        </div>
      </div>
    </Modal>
  );
};

export default AlignModal;
