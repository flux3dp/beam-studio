import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { Button, ConfigProvider, Modal } from 'antd';
import Cropper from 'cropperjs';

import constant from '@core/app/actions/beambox/constant';
import { useStorageStore } from '@core/app/stores/storageStore';
import Select from '@core/app/widgets/AntdSelect';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import calculateBase64 from '@core/helpers/image-edit-panel/calculate-base64';
import handleFinish from '@core/helpers/image-edit-panel/handle-finish';
import type { CropperDimension } from '@core/helpers/image-edit-panel/preprocess';
import { preprocessByUrl } from '@core/helpers/image-edit-panel/preprocess';
import { useImageEditTask } from '@core/helpers/image-edit-panel/useImageEditTask';
import jimpHelper from '@core/helpers/jimp-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './CropPanel.module.scss';
import type { CustomCrop } from './customCrop';
import { customPixelSize, startCustomCrop } from './customCrop';
import { CustomCropControls, CustomCropFrame } from './CustomCropControls';
import useImageDialogSize from './useImageDialogSize';

interface Props {
  image: SVGImageElement;
  onClose: () => void;
  src: string;
}

interface HistoryItem {
  blobUrl: string;
  dimension: CropperDimension;
  // A custom step starts a fresh preview mapped to its exact original pixel bounds.
  preview: CropSize;
  source: CropperDimension;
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

  useNewShortcutsScope();

  const { cancel, run } = useImageEditTask(image, src);
  const cropperRef = useRef<Cropper>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  const originalSizeRef = useRef({ height: 0, width: 0 });
  const historyRef = useRef<HistoryItem[]>([]);
  const cropFrameRef = useRef<null | number>(null);
  const isInch = useStorageStore((storageState) => storageState.isInch);
  const generation = useRef(0);
  const loadedPreview = useRef<null | string>(null);
  const session = useRef<null | { data?: Cropper.Data; ready: boolean; scale: number }>(null);
  const ratioLabelId = useId();
  const [custom, setCustom] = useState<CustomCrop | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  // crop size in element units along the image's own axes, as OK would commit it; null until a valid box exists
  const [cropSize, setCropSize] = useState<CropSize | null>(null);
  // the same size, updated only when a crop interaction ends, for screen readers
  const [announcedSize, setAnnouncedSize] = useState<CropSize | null>(null);
  const [emptyBox, setEmptyBox] = useState(false);
  const [isFullFrame, setIsFullFrame] = useState(true);
  const { isFullColor, isShading, threshold } = useMemo(
    () => ({
      isFullColor: image.getAttribute('data-fullcolor') === '1',
      isShading: image.getAttribute('data-shading') === 'true',
      threshold: Number.parseInt(image.getAttribute('data-threshold') || '128', 10),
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

  const close = () => {
    cancel();
    onClose();
  };

  useEffect(() => {
    const entries: HistoryItem[] = [];
    let mounted = true;

    historyRef.current = entries;
    setIsProcessing(false);
    setIsFullFrame(true);
    setEmptyBox(false);
    setCustom(null);
    setCropSize(null);
    setAnnouncedSize(null);
    setState({
      aspectRatio: Number.NaN,
      blobUrl: src,
      displayBase64: '',
      height: 0,
      imgAspectRatio: Number.NaN,
      width: 0,
    });

    run(async (isCurrent) => {
      const { blobUrl, dimension, originalHeight, originalWidth } = await preprocessByUrl(src);
      const { height, width } = dimension;

      try {
        if (!isCurrent()) return;

        const displayBase64 = await calculateBase64(blobUrl, isShading, threshold, isFullColor);

        if (!isCurrent() || !displayBase64) return;

        originalSizeRef.current = { height: originalHeight, width: originalWidth };
        entries.push({
          blobUrl,
          dimension,
          preview: dimension,
          source: { height: originalHeight, width: originalWidth, x: 0, y: 0 },
        });
        setState({
          aspectRatio: Number.NaN,
          blobUrl,
          displayBase64,
          height,
          imgAspectRatio: width / height,
          width,
        });
      } finally {
        if (!entries.length && blobUrl !== src) URL.revokeObjectURL(blobUrl);
      }
    }).then(() => {
      // useImageEditTask reports decoder errors. There is no cropper to
      // retry from when the very first preview failed.
      if (mounted && !entries.length) onClose();
    });

    return () => {
      mounted = false;

      for (const { blobUrl } of entries) {
        if (blobUrl !== src) URL.revokeObjectURL(blobUrl);
      }
    };
  }, [isFullColor, isShading, onClose, run, src, threshold]);

  const getDimensionFromCropper = (): CropperDimension | null => {
    // A resize can be between destroying the old instance and the new ready event.
    const cropData = (!session.current?.ready && session.current?.data) || cropperRef.current?.getData();
    const previewImage = previewImageRef.current;

    if (!cropData || !previewImage || !historyRef.current.length) return null;

    const x = Math.max(0, Math.round(cropData.x));
    const y = Math.max(0, Math.round(cropData.y));
    const width = Math.min(previewImage.naturalWidth - x, Math.round(cropData.width));
    const height = Math.min(previewImage.naturalHeight - y, Math.round(cropData.height));

    return width > 0 && height > 0 ? { height, width, x, y } : null;
  };

  /** The resized preview rounds each axis independently. Map the edges, including the last pixel. */
  const getCommitRect = (box: CropperDimension) => {
    const { dimension, preview, source } = historyRef.current.at(-1)!;
    const mapX = (x: number) => source.x + Math.floor(((dimension.x + x) * source.width) / preview.width);
    const mapY = (y: number) => source.y + Math.floor(((dimension.y + y) * source.height) / preview.height);
    const x = mapX(box.x);
    const y = mapY(box.y);

    return { height: mapY(box.y + box.height) - y, width: mapX(box.x + box.width) - x, x, y };
  };

  // A "meet" image may occupy only part of its SVG frame. Map both the
  // physical readout and the committed rectangle into that same content box.
  const contentFrame = () => {
    const { height, width } = originalSizeRef.current;
    const frame = {
      height: Number.parseFloat(image.getAttribute('height') ?? ''),
      width: Number.parseFloat(image.getAttribute('width') ?? ''),
      x: Number.parseFloat(image.getAttribute('x') ?? '0'),
      y: Number.parseFloat(image.getAttribute('y') ?? '0'),
    };
    const aspect = image.getAttribute('preserveAspectRatio')?.trim() || 'xMidYMid meet';
    const align = /^x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+meet)?$/.exec(aspect);

    if (image.localName !== 'image' || !align) return frame;

    const scale = Math.min(frame.width / width, frame.height / height);
    const offset = (edge: string) => (edge === 'Min' ? 0 : edge === 'Mid' ? 0.5 : 1);

    return {
      height: height * scale,
      width: width * scale,
      x: frame.x + (frame.width - width * scale) * offset(align[1]),
      y: frame.y + (frame.height - height * scale) * offset(align[2]),
    };
  };

  const updateCropInfo = (announce: boolean) => {
    const box = getDimensionFromCropper();
    const previewImage = previewImageRef.current;

    if (!box || !previewImage) {
      setCropSize(null);
      setAnnouncedSize(null);
      setEmptyBox(true);

      return;
    }

    setEmptyBox(false);

    const { height: boxH, width: boxW, x: boxX, y: boxY } = box;

    setIsFullFrame(
      boxX === 0 && boxY === 0 && boxW === previewImage.naturalWidth && boxH === previewImage.naturalHeight,
    );

    const { height, width } = getCommitRect(box);
    const { height: originalHeight, width: originalWidth } = originalSizeRef.current;
    const { height: elemH, width: elemW } = contentFrame();
    const size =
      width > 0 && height > 0 && originalWidth > 0 && originalHeight > 0
        ? { height: (elemH * height) / originalHeight, width: (elemW * width) / originalWidth }
        : null;

    setCropSize(size);

    if (announce) setAnnouncedSize(size);
  };

  const stopCropper = () => {
    generation.current += 1;

    if (cropFrameRef.current !== null) {
      cancelAnimationFrame(cropFrameRef.current);
      cropFrameRef.current = null;
    }

    cropperRef.current?.destroy();
    cropperRef.current = null;
    session.current = null;
  };

  const startCropper = (aspectRatio = Number.NaN, data?: Cropper.Data) => {
    if (loadedPreview.current !== displayBase64 || !scale || !previewImageRef.current) return;

    stopCropper();

    const current = generation.current;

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

  const { blobUrl } = state;

  const pixelSize = cropSize && customPixelSize(image, originalSizeRef.current);
  const blocked =
    isProcessing ||
    (!custom && emptyBox) ||
    Boolean(custom && (custom.invalid || (custom.rounded && !custom.accepted)));
  const fullFrame = custom
    ? custom.box.width === custom.bounds.width && custom.box.height === custom.bounds.height
    : isFullFrame;

  const selectRatio = (value: 'custom' | number) => {
    if (value === 'custom') {
      const box = getDimensionFromCropper();

      if (!box || !pixelSize) return;

      const bounds = getCommitRect({ height, width, x: 0, y: 0 });

      setCustom(startCustomCrop(bounds, getCommitRect(box), pixelSize));
      stopCropper();

      return;
    }

    setCustom(null);
    startCropper(value === 0 ? state.imgAspectRatio : value);
    setState((prev) => ({ ...prev, aspectRatio: value }));
  };

  const crop = (commit: boolean) => {
    const box = custom?.box ?? getDimensionFromCropper();
    const stage = historyRef.current.at(-1);

    if (!box || !stage || blocked) return;

    const { height, width, x, y } = commit && !custom ? getCommitRect(box) : box;
    const { height: originalHeight, width: originalWidth } = originalSizeRef.current;
    const { dimension } = stage;
    const bounds = custom?.bounds ?? dimension;

    if (commit && width === originalWidth && height === originalHeight) {
      close();

      return;
    }

    if (!commit && width === bounds.width && height === bounds.height) return;

    return run(async (isCurrent) => {
      setIsProcessing(true);

      let result: null | string = null;

      try {
        result = await jimpHelper.cropImage(commit || custom ? src : blobUrl, x, y, width, height);

        if (!result) throw new Error('Empty crop result');

        if (!isCurrent()) return;

        let next = {
          blobUrl: result,
          dimension: { height, width, x: dimension.x + x, y: dimension.y + y },
          preview: stage.preview,
          source: stage.source,
        };

        if (!commit && custom) {
          const preview = await preprocessByUrl(result);

          if (preview.blobUrl !== result) URL.revokeObjectURL(result);

          result = preview.blobUrl;
          next = { blobUrl: result, dimension: preview.dimension, preview: preview.dimension, source: box };

          if (!isCurrent()) return;
        }

        const displayBase64 = await calculateBase64(result, isShading, threshold, isFullColor);

        if (!isCurrent() || !displayBase64) return;

        if (commit) {
          const { height: elemH, width: elemW, x: left, y: top } = contentFrame();
          const newX = left + (x * elemW) / originalWidth;
          const newY = top + (y * elemH) / originalHeight;

          if (!(elemW > 0 && elemH > 0) || !Number.isFinite(newX) || !Number.isFinite(newY)) return;

          handleFinish(image, result, displayBase64, {
            height: (elemH * height) / originalHeight,
            width: (elemW * width) / originalWidth,
            x: newX,
            y: newY,
          });
          result = null; // the document and its history now own this URL
          close();
        } else {
          const { height, width } = next.dimension;

          historyRef.current.push(next);
          result = null; // the working history now owns this URL
          setCustom(null);

          if (custom) setCropSize(null);

          setState((prev) => ({
            ...prev,
            aspectRatio: Number.NaN,
            blobUrl: next.blobUrl,
            displayBase64,
            height,
            width,
          }));
        }
      } finally {
        if (result && result !== src && result !== blobUrl) URL.revokeObjectURL(result);

        if (isCurrent()) setIsProcessing(false);
      }
    });
  };

  const handleUndo = () => {
    const previous = historyRef.current.at(-2);

    if (!previous || isProcessing) return;

    return run(async (isCurrent) => {
      setIsProcessing(true);

      try {
        const { blobUrl: newUrl, dimension } = previous;
        const { height, width } = dimension;
        const displayBase64 = await calculateBase64(newUrl, isShading, threshold, isFullColor);

        if (!isCurrent() || !displayBase64) return;

        // Keep the working entry usable if restoring its predecessor fails.
        const removed = historyRef.current.pop();

        if (removed && removed.blobUrl !== src) URL.revokeObjectURL(removed.blobUrl);

        setCustom(null);

        if (custom) setCropSize(null);

        setState((prev) => ({ ...prev, aspectRatio: Number.NaN, blobUrl: newUrl, displayBase64, height, width }));
      } finally {
        if (isCurrent()) setIsProcessing(false);
      }
    });
  };

  useLayoutEffect(() => {
    // Changing steps invalidates the old cropper, but identical previews (e.g. solid
    // colors) reuse an already loaded img and will never dispatch another load.
    if (loadedPreview.current !== displayBase64) loadedPreview.current = null;

    return stopCropper;
  }, [blobUrl, displayBase64]);

  useLayoutEffect(() => {
    const previous = session.current;

    // Only rebuild when the fitted image actually changes size. A longer label can
    // resize the stage while leaving a width-limited image the same size.
    if (custom || !scale || loadedPreview.current !== displayBase64 || previous?.scale === scale) return;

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
          <Button key="cancel" onClick={close}>
            {tGlobal.cancel}
          </Button>,
          <Button disabled={blocked} key="ok" onClick={() => crop(true)} type="primary">
            {tGlobal.ok}
          </Button>,
        ]}
        maskClosable={false}
        onCancel={close}
        open
        styles={{ content: { height: dialog.height } }}
        title={t.crop}
        width={dialog.width}
      >
        <div className={styles['top-buttons']} ref={dialog.setControls}>
          <Button disabled={isProcessing || historyRef.current.length <= 1} onClick={handleUndo}>
            {t.undo_crop}
          </Button>
          <Button disabled={blocked || fullFrame} onClick={() => crop(false)}>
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
                loadedPreview.current = displayBase64;

                if (!custom) startCropper(aspectRatio);
              }}
              ref={previewImageRef}
              src={displayBase64 || undefined}
            />
            {custom && <CustomCropFrame crop={custom} disabled={isProcessing} onChange={setCustom} />}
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
              disabled={isProcessing}
              onChange={selectRatio}
              options={[
                { label: '1:1', value: 1 },
                { label: t.original, value: 0 },
                { label: t.free, value: Number.NaN },
                { label: '16:9', value: 16 / 9 },
                { label: '4:3', value: 4 / 3 },
                ...(pixelSize ? [{ label: t.crop_custom, value: 'custom' }] : []),
              ]}
              value={custom ? 'custom' : state.aspectRatio}
            />
          </div>
          {custom ? (
            <CustomCropControls crop={custom} disabled={isProcessing} key={unit} onChange={setCustom} unit={unit} />
          ) : (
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
          )}
        </div>
        {!custom && (
          <span aria-live="polite" className={styles['visually-hidden']} role="status">
            {announcedSize ? describeSize(announcedSize) : ''}
          </span>
        )}
      </Modal>
    </ConfigProvider>
  );
};

export default CropPanel;
