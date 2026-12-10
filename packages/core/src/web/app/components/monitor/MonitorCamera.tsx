import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { Button, Spin } from 'antd';
import classNames from 'classnames';
import type { Subscription } from 'rxjs';
import { match } from 'ts-pattern';

import { legacyBeamSeriesModels } from '@core/app/actions/beambox/constant';
import DeviceMaster from '@core/helpers/device-master';
import useI18n from '@core/helpers/useI18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import styles from './MonitorCamera.module.scss';
import focusActiveTab from './widgets/focusActiveTab';

/** No frame shown for this long, from the start of an attempt or the last frame: the camera failed. */
export const FRAME_TIMEOUT = 8000;

const hdChecked: { [key: string]: number } = {};

const getImageSize = (url: string, onSize: (size: number[]) => void) => {
  const img = new Image();

  img.onload = () => {
    onSize([img.naturalWidth, img.naturalHeight]);
  };
  img.src = url;
};

type CameraState = 'connecting' | 'error' | 'streaming';

interface MonitorCameraProps {
  device: IDeviceInfo;
}

const MonitorCamera = ({ device }: MonitorCameraProps): React.JSX.Element => {
  const lang = useI18n();
  const [isHd, setIsHd] = useState(false);
  const [cameraState, setCameraState] = useState<CameraState>('connecting');
  // every Retry is a new attempt; a late result from an older one is discarded
  const [attempt, setAttempt] = useState(0);
  const imageRef = useRef<HTMLImageElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const retryRef = useRef<HTMLButtonElement>(null);
  // the current attempt's handler for a frame that was shown, which restarts the frame timeout
  const onFrameShownRef = useRef<() => void>(() => {});
  const isMountedRef = useRef(true);

  const isBeamboxCamera = useMemo(() => legacyBeamSeriesModels.has(device.model), [device.model]);

  const deviceRef = useRef(device);

  deviceRef.current = device;

  const processImage = useCallback(({ imgBlob }: { imgBlob: Blob }) => {
    const cameraImage = imageRef.current;

    if (!cameraImage) {
      return;
    }

    const url = URL.createObjectURL(imgBlob);
    const currentDevice = deviceRef.current;

    if (currentDevice) {
      if (!hdChecked[currentDevice.serial]) {
        getImageSize(url, (size: number[]) => {
          console.log('image size', size);

          if (size[0] > 720) {
            hdChecked[currentDevice.serial] = 2;
          } else if (size[0] > 0) {
            hdChecked[currentDevice.serial] = 1;
          }
        });
      }

      setIsHd(hdChecked[currentDevice.serial] !== 1);
    }

    const originalUrl = cameraImage.getAttribute('src');

    if (originalUrl) {
      URL.revokeObjectURL(originalUrl);
    }

    cameraImage.setAttribute('src', url);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let subscription: Subscription | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // false once this attempt has failed or was left (unmount / Retry)
    let isActive = true;
    let isCurrent = true;

    const clearImage = () => {
      const lastUrl = imageRef.current?.getAttribute('src');

      if (lastUrl) URL.revokeObjectURL(lastUrl);

      imageRef.current?.removeAttribute('src');
    };

    const fail = (error?: unknown) => {
      if (!isActive) return;

      if (error) console.error('Failed to start the camera stream', error);

      isActive = false;
      clearTimeout(timer);
      subscription?.unsubscribe();
      DeviceMaster.disconnectCamera();
      clearImage();
      setCameraState('error');
    };

    const restartTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fail(), FRAME_TIMEOUT);
    };

    onFrameShownRef.current = () => {
      if (!isActive) return;

      restartTimer();
      setCameraState('streaming');
    };

    const startCamera = async () => {
      restartTimer();

      try {
        const cameraStream = await DeviceMaster.streamCamera();

        if (!isActive) {
          // Left or timed out while connecting: release the camera, unless a newer attempt (Retry)
          // owns it by now.
          if (isCurrent || !isMountedRef.current) DeviceMaster.disconnectCamera();

          return;
        }

        subscription = cameraStream.subscribe({
          complete: () => fail(),
          error: (error: unknown) => fail(error),
          next: processImage,
        });
      } catch (error) {
        fail(error);
      }
    };

    startCamera();

    return () => {
      isCurrent = false;

      if (!isActive) return;

      isActive = false;
      clearTimeout(timer);
      subscription?.unsubscribe();
      DeviceMaster.disconnectCamera();
      clearImage();
    };
  }, [attempt, processImage]);

  const handleRetry = () => {
    if (cameraState !== 'error') return;

    const hadFocus = document.activeElement === retryRef.current;

    setCameraState('connecting');
    setAttempt((value) => value + 1);

    // the Retry button goes away while connecting: do not leave focus on nothing
    if (hadFocus) focusActiveTab(slotRef.current);
  };

  const className = classNames('camera-image', styles.image, {
    'beambox-camera': isBeamboxCamera,
    hd: isHd,
    [styles.hidden]: cameraState !== 'streaming',
  });

  const status = match(cameraState)
    .with('connecting', () => lang.message.connectingCamera)
    .with('streaming', () => lang.message.connected)
    .with('error', () => lang.monitor.camera_image_unavailable)
    .exhaustive();

  return (
    <div className={classNames('camera', styles.slot)} ref={slotRef}>
      <div aria-live="polite" className={styles['visually-hidden']} role="status">
        {status}
      </div>
      {cameraState === 'error' ? null : (
        <img
          alt={lang.monitor.camera}
          className={className}
          id="camera-image"
          onLoad={() => onFrameShownRef.current()}
          ref={imageRef}
        />
      )}
      {cameraState === 'connecting' ? (
        <>
          <Spin />
          <div aria-hidden>{lang.message.connectingCamera}</div>
        </>
      ) : null}
      {cameraState === 'error' ? (
        <>
          <div aria-hidden>{lang.monitor.camera_image_unavailable}</div>
          <Button onClick={handleRetry} ref={retryRef}>
            {lang.alert.retry}
          </Button>
        </>
      ) : null}
    </div>
  );
};

export default MonitorCamera;
