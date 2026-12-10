import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Button, ConfigProvider, Modal } from 'antd';
import Cropper from 'cropperjs';

import constant from '@core/app/actions/beambox/constant';
import progressCaller from '@core/app/actions/progress-caller';
import { useStorageStore } from '@core/app/stores/storageStore';
import Select from '@core/app/widgets/AntdSelect';
import calculateBase64 from '@core/helpers/image-edit-panel/calculate-base64';
import handleFinish from '@core/helpers/image-edit-panel/handle-finish';
import type { CropperDimension } from '@core/helpers/image-edit-panel/preprocess';
import { preprocessByUrl } from '@core/helpers/image-edit-panel/preprocess';
import jimpHelper from '@core/helpers/jimp-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './CropPanel.module.scss';
import useImageDialogSize from './useImageDialogSize';

interface Props {
  image: SVGImageElement;
  onClose: () => void;
  src: string;
}

interface HistoryItem {
  blobUrl: string;
  dimension: CropperDimension;
}

interface CropSize {
  height: number;
  width: number;
}

const CropPanel = ({ image, onClose, src }: Props): React.JSX.Element => {
  const {
    beambox: { photo_edit_panel: t },
    global: tGlobal,
  } = useI18n();
  const cropperRef = useRef<Cropper>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  const originalSizeRef = useRef({ height: 0, width: 0 });
  const historyRef = useRef<HistoryItem[]>([]);
  const cropFrameRef = useRef<null | number>(null);
  const isInch = useStorageStore((storageState) => storageState.isInch);
  const generation = useRef(0);
  const loadedImage = useRef<null | string>(null);
  const session = useRef<null | { data?: Cropper.Data; ready: boolean; scale: number }>(null);
  const ratioLabelId = useId();
  const [isProcessing, setIsProcessing] = useState(false);
  // crop size in element units along the image's own axes, as OK would commit it; null until a valid box exists
  const [cropSize, setCropSize] = useState<CropSize | null>(null);
  // the same size, updated only when a crop interaction ends, for screen readers
  const [announcedSize, setAnnouncedSize] = useState<CropSize | null>(null);
  const [isFullFrame, setIsFullFrame] = useState(true);
  const { isFullColor, isShading, threshold } = useMemo(
    () => ({
      isFullColor: image.getAttribute('data-fullcolor') === '1',
      isShading: image.getAttribute('data-shading') === 'true',
      threshold: Number.parseInt(image.getAttribute('data-threshold'), 10),
    }),
    [image],
  );
  const [state, setState] = useState({
    aspectRatio: Number.NaN,
    blobUrl: src,
    displayBase64: '',
    height: 0,
    imgAspectRatio: Number.NaN,
    width: 0,
  });

  const { displayBase64, height, width } = state;
  const dialog = useImageDialogSize(width, height);
  const scale =
    width && height ? Math.max(0, Math.min((dialog.hostWidth - 16) / width, (dialog.hostHeight - 16) / height)) : 0;
  const aspectRatio = state.aspectRatio === 0 ? state.imgAspectRatio : state.aspectRatio;

  const preprocess = async () => {
    progressCaller.openNonstopProgress({ id: 'photo-edit-processing', message: t.processing });

    const { blobUrl, dimension, originalHeight, originalWidth } = await preprocessByUrl(src);
    const { height, width } = dimension;

    originalSizeRef.current = { height: originalHeight, width: originalWidth };
    historyRef.current.push({ blobUrl, dimension });

    const displayBase64 = await calculateBase64(blobUrl, isShading, threshold, isFullColor);

    setState({
      aspectRatio: Number.NaN,
      blobUrl,
      displayBase64,
      height,
      imgAspectRatio: width / height,
      width,
    });
    progressCaller.popById('photo-edit-processing');
  };

  const cleanUpHistory = () => {
    for (let i = 0; i < historyRef.current.length; i += 1) {
      const { blobUrl } = historyRef.current[i];

      if (blobUrl !== src) {
        URL.revokeObjectURL(blobUrl);
      }
    }
  };

  useEffect(() => {
    preprocess();

    return () => {
      cleanUpHistory();
    };
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const getDimensionFromCropper = () => {
    // A resize can be between destroying the old instance and the new ready event.
    const cropData = (!session.current?.ready && session.current?.data) || cropperRef.current.getData();
    const previewImage = previewImageRef.current;
    const x = Math.round(cropData.x);
    const y = Math.round(cropData.y);
    const width = Math.min(previewImage.naturalWidth - x, Math.round(cropData.width));
    const height = Math.min(previewImage.naturalHeight - y, Math.round(cropData.height));

    return { height, width, x, y };
  };

  /** The crop rectangle in source-image pixels, as OK commits it (current box + staged crops) */
  const getCommitRect = () => {
    let { height, width, x, y } = getDimensionFromCropper();
    const { height: resizedH, width: resizedW } = historyRef.current[0].dimension;
    const { x: currentX, y: currentY } = historyRef.current[historyRef.current.length - 1].dimension;
    const { height: originalHeight, width: originalWidth } = originalSizeRef.current;
    const ratio = originalWidth > originalHeight ? originalWidth / resizedW : originalHeight / resizedH;

    x += currentX;
    y += currentY;
    x = Math.floor(x * ratio);
    y = Math.floor(y * ratio);
    width = Math.floor(width * ratio);
    height = Math.floor(height * ratio);

    return { height, width, x, y };
  };

  const updateCropInfo = (announce: boolean) => {
    if (!cropperRef.current || !previewImageRef.current || historyRef.current.length === 0) return;

    const { height: boxH, width: boxW, x: boxX, y: boxY } = getDimensionFromCropper();
    const previewImage = previewImageRef.current;

    setIsFullFrame(
      boxX === 0 && boxY === 0 && boxW === previewImage.naturalWidth && boxH === previewImage.naturalHeight,
    );

    const { height, width } = getCommitRect();
    const { height: originalHeight, width: originalWidth } = originalSizeRef.current;
    const elemW = Number.parseFloat(image.getAttribute('width') ?? '');
    const elemH = Number.parseFloat(image.getAttribute('height') ?? '');
    const size =
      width > 0 && height > 0 && originalWidth > 0 && originalHeight > 0
        ? { height: (elemH * height) / originalHeight, width: (elemW * width) / originalWidth }
        : null;

    setCropSize(size);

    if (announce) setAnnouncedSize(size);
  };

  const startCropper = (aspectRatio = Number.NaN, data?: Cropper.Data) => {
    if (loadedImage.current !== state.blobUrl || !scale || !previewImageRef.current) return;

    const current = ++generation.current;

    if (cropFrameRef.current !== null) {
      cancelAnimationFrame(cropFrameRef.current);
      cropFrameRef.current = null;
    }

    if (cropperRef.current) {
      cropperRef.current.destroy();
    }

    session.current = { data, ready: false, scale };
    cropperRef.current = new Cropper(previewImageRef.current, {
      aspectRatio,
      autoCropArea: 1,
      crop: () => {
        if (current !== generation.current || cropFrameRef.current !== null) return;

        cropFrameRef.current = requestAnimationFrame(() => {
          cropFrameRef.current = null;
          updateCropInfo(false);
        });
      },
      cropend: () => current === generation.current && updateCropInfo(true),
      minContainerHeight: 1,
      minContainerWidth: 1,
      minCropBoxHeight: 1,
      minCropBoxWidth: 1,
      ready: () => {
        if (current !== generation.current) return;

        if (data) cropperRef.current?.setData(data);

        if (session.current) session.current.ready = true;

        updateCropInfo(!data);
      },
      responsive: false,
      viewMode: 2,
      zoomable: false,
    });
  };

  const handleComplete = async () => {
    if (!cropperRef.current) {
      return;
    }

    const { height, width, x, y } = getCommitRect();
    const { height: originalHeight, width: originalWidth } = originalSizeRef.current;

    if (width === originalWidth && height === originalHeight) {
      onClose();

      return;
    }

    progressCaller.openNonstopProgress({ id: 'photo-edit-processing', message: t.processing });

    const result = await jimpHelper.cropImage(src, x, y, width, height);
    const base64 = await calculateBase64(result, isShading, threshold, isFullColor);
    const elemW = Number.parseFloat(image.getAttribute('width'));
    const elemH = Number.parseFloat(image.getAttribute('height'));
    const newX = Number.parseFloat(image.getAttribute('x')) + (x / originalWidth) * elemW;
    const newY = Number.parseFloat(image.getAttribute('y')) + (y / originalHeight) * elemH;
    const newWidth = (elemW * width) / originalWidth;
    const newHeight = (elemH * height) / originalHeight;

    handleFinish(image, result, base64, { height: newHeight, width: newWidth, x: newX, y: newY });
    progressCaller.popById('photo-edit-processing');
    onClose();
  };

  const { blobUrl } = state;
  const handleApply = async () => {
    if (!cropperRef.current) {
      return;
    }

    const { height, width, x, y } = getDimensionFromCropper();
    const previewImage = previewImageRef.current;

    if (x === 0 && y === 0 && width === previewImage.naturalWidth && height === previewImage.naturalHeight) {
      return;
    }

    setIsProcessing(true);
    progressCaller.openNonstopProgress({ id: 'photo-edit-processing', message: t.processing });

    try {
      const result = await jimpHelper.cropImage(blobUrl, x, y, width, height);

      if (result) {
        const displayBase64 = await calculateBase64(result, isShading, threshold, isFullColor);
        const { dimension } = historyRef.current[historyRef.current.length - 1];

        historyRef.current.push({
          blobUrl: result,
          dimension: {
            height,
            width,
            x: dimension.x + x,
            y: dimension.y + y,
          },
        });
        // the new working image restarts the cropper unconstrained, so show Free
        setState((prev) => ({ ...prev, aspectRatio: Number.NaN, blobUrl: result, displayBase64, height, width }));
      }
    } catch (error) {
      console.error('Failed to crop image', error);
    } finally {
      progressCaller.popById('photo-edit-processing');
      setIsProcessing(false);
    }
  };

  const handleUndo = async () => {
    if (historyRef.current.length === 1) {
      return;
    }

    setIsProcessing(true);
    progressCaller.openNonstopProgress({ id: 'photo-edit-processing', message: t.processing });

    try {
      const { blobUrl: currentUrl } = historyRef.current.pop();

      URL.revokeObjectURL(currentUrl);

      const { blobUrl: newUrl, dimension } = historyRef.current[historyRef.current.length - 1];
      const { height, width } = dimension;
      const displayBase64 = await calculateBase64(newUrl, isShading, threshold, isFullColor);

      // the restored working image restarts the cropper unconstrained, so show Free
      setState((prev) => ({ ...prev, aspectRatio: Number.NaN, blobUrl: newUrl, displayBase64, height, width }));
    } catch (error) {
      console.error('Failed to undo crop', error);
    } finally {
      progressCaller.popById('photo-edit-processing');
      setIsProcessing(false);
    }
  };

  useLayoutEffect(() => {
    // Changing history entries invalidates pending crop/ready callbacks, even before img.onload.
    loadedImage.current = null;
    session.current = null;

    return () => {
      generation.current += 1;

      if (cropFrameRef.current !== null) cancelAnimationFrame(cropFrameRef.current);

      cropFrameRef.current = null;
      cropperRef.current?.destroy();
      cropperRef.current = null;
    };
  }, [blobUrl]);

  useLayoutEffect(() => {
    const previous = session.current;

    // Only rebuild when the fitted image actually changes size. A longer label can
    // resize the stage while leaving a width-limited image the same size.
    if (!scale || loadedImage.current !== blobUrl || previous?.scale === scale) return;

    const data = previous?.ready ? cropperRef.current?.getData() : previous?.data;

    startCropper(aspectRatio, data);
  });

  const { precision, unit } = isInch ? { precision: 4, unit: 'in' } : { precision: 2, unit: 'mm' };
  const formatLength = (val: number) => (val / constant.dpmm / (isInch ? 25.4 : 1)).toFixed(precision);
  const describeSize = (size: CropSize | null) =>
    size
      ? `${tGlobal.width} ${formatLength(size.width)} ${unit}, ${tGlobal.height} ${formatLength(size.height)} ${unit}`
      : '—';

  return (
    <ConfigProvider
      theme={
        dialog.phone ? { components: { Button: { borderRadius: 100 }, Select: { borderRadius: 100 } } } : undefined
      }
    >
      <Modal
        centered
        className={styles.dialog}
        footer={[
          <Button key="cancel" onClick={onClose}>
            {tGlobal.cancel}
          </Button>,
          <Button key="ok" onClick={handleComplete} type="primary">
            {tGlobal.ok}
          </Button>,
        ]}
        maskClosable={false}
        onCancel={onClose}
        open
        styles={{ content: { height: dialog.height } }}
        title={t.crop}
        width={dialog.width}
      >
        <div className={styles['top-buttons']} ref={dialog.setControls}>
          <Button disabled={isProcessing || historyRef.current.length <= 1} onClick={handleUndo}>
            {t.undo_crop}
          </Button>
          <Button disabled={isProcessing || isFullFrame} onClick={handleApply}>
            {t.crop_and_continue}
          </Button>
        </div>
        <div className={styles.stage} ref={dialog.setHost}>
          <div
            className={styles.host}
            data-pixelated={scale >= 2}
            style={{ height: height * scale, width: width * scale }}
          >
            <img
              onLoad={() => {
                loadedImage.current = blobUrl;
                startCropper(aspectRatio);
              }}
              ref={previewImageRef}
              src={displayBase64 || undefined}
            />
          </div>
        </div>
        <div className={styles.properties}>
          <div className={styles.field}>
            <span className={styles.label} id={ratioLabelId}>
              {t.aspect_ratio}
            </span>
            <Select
              aria-labelledby={ratioLabelId}
              className={styles.select}
              onChange={(val) => {
                startCropper(val === 0 ? state.imgAspectRatio : val);
                setState((prev) => ({ ...prev, aspectRatio: val }));
              }}
              options={[
                { label: '1:1', value: 1 },
                { label: t.original, value: 0 },
                { label: t.free, value: Number.NaN },
                { label: '16:9', value: 16 / 9 },
                { label: '4:3', value: 4 / 3 },
              ]}
              value={state.aspectRatio}
            />
          </div>
          <div className={styles.field}>
            <span className={styles.label}>{t.crop_size}</span>
            <output aria-label={describeSize(cropSize)} aria-live="off" className={styles.size}>
              {cropSize ? (
                <>
                  <span>{formatLength(cropSize.width)}</span>{' '}
                  <span>
                    × {formatLength(cropSize.height)} {unit}
                  </span>
                </>
              ) : (
                '—'
              )}
            </output>
          </div>
        </div>
        <span aria-live="polite" className={styles['visually-hidden']} role="status">
          {announcedSize ? describeSize(announcedSize) : ''}
        </span>
      </Modal>
    </ConfigProvider>
  );
};

export default CropPanel;
