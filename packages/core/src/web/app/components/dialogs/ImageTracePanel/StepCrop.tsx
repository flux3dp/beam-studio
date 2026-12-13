import React, { useCallback, useEffect, useRef, useState } from 'react';

import { Modal, Spin } from 'antd';
import Cropper from 'cropperjs';

import alertCaller from '@core/app/actions/alert-caller';
import PreviewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import { loadPreviewImage, previewCanvasBlob } from '@core/helpers/image/previewImage';
import useI18n from '@core/helpers/useI18n';

interface Props {
  onCancel: () => void;
  onCropFinish: (data: Cropper.Data, url: string) => void;
}

const MODAL_PADDING_X = 80;
const MODAL_PADDING_Y = 170;

const StepCrop = ({ onCancel, onCropFinish }: Props): React.JSX.Element => {
  const { auto_fit, beambox } = useI18n();
  const lang = beambox.image_trace_panel;
  const [croppedCameraCanvasBlobUrl, setCroppedCameraCanvasBlobUrl] = useState('');

  const cropperRef = useRef<Cropper | null>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);

  const { maxX, maxY, minX, minY } = PreviewModeBackgroundDrawer.getCoordinates();
  const width = maxX - minX;
  const height = maxY - minY;

  const handleFailure = useCallback(() => {
    onCancel();
    alertCaller.popUpError({ message: auto_fit.preview_first });
  }, [auto_fit.preview_first, onCancel]);

  useEffect(() => {
    let disposed = false;
    let cropUrl: string | undefined;

    const initImage = async () => {
      try {
        const url = await PreviewModeBackgroundDrawer.getCameraCanvasUrl();

        if (disposed) return;

        const img = await loadPreviewImage(url);

        if (disposed) return;

        const canvas = document.createElement('canvas');

        canvas.width = width;
        canvas.height = height;

        const context = canvas.getContext('2d');

        if (!context) throw new Error('Could not create camera preview crop');

        context.drawImage(img, minX, minY, width, height, 0, 0, width, height);

        const blob = await previewCanvasBlob(canvas);

        if (disposed) return;

        cropUrl = URL.createObjectURL(blob);
        setCroppedCameraCanvasBlobUrl(cropUrl);
      } catch (error) {
        if (disposed) return;

        console.error(error);
        handleFailure();
      }
    };

    void initImage();

    return () => {
      disposed = true;
      cropperRef.current?.destroy();
      cropperRef.current = null;

      if (cropUrl) URL.revokeObjectURL(cropUrl);
    };
  }, [handleFailure, height, minX, minY, width]);

  const startCropper = () => {
    if (!previewImageRef.current) {
      return;
    }

    cropperRef.current = new Cropper(previewImageRef.current, {
      viewMode: 2,
      zoomable: false,
    });
  };

  const handleCrop = async () => {
    const cropper = cropperRef.current;

    if (!cropper) return;

    try {
      const cropData = cropper.getData();
      const blob = await previewCanvasBlob(cropper.getCroppedCanvas());

      if (cropperRef.current === cropper) onCropFinish(cropData, URL.createObjectURL(blob));
    } catch (error) {
      if (cropperRef.current !== cropper) return;

      console.error(error);
      handleFailure();
    }
  };

  const maxWidth = window.innerWidth - MODAL_PADDING_X;
  const maxHeight = window.innerHeight - MODAL_PADDING_Y;
  const isWideImage = width / maxWidth > height / maxHeight;

  return (
    <Modal
      centered
      closable={false}
      maskClosable={false}
      okText={lang.next}
      onCancel={onCancel}
      onOk={handleCrop}
      open
      width={isWideImage ? maxWidth : undefined}
    >
      {croppedCameraCanvasBlobUrl === '' ? (
        <Spin />
      ) : (
        <div>
          <img
            onError={handleFailure}
            onLoad={startCropper}
            ref={previewImageRef}
            src={croppedCameraCanvasBlobUrl}
            style={isWideImage ? { width: `${maxWidth}px` } : { height: `${maxHeight}px` }}
          />
        </div>
      )}
    </Modal>
  );
};

export default StepCrop;
