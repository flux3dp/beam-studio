import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';

import { PreviewMode } from '@core/app/constants/cameraConstants';

/**
 * when the photos on the canvas background were taken (ms epoch): a single photo has first === last;
 * 'unknown' when imagery of unknown time is present; undefined when there is no photo
 */
export type PreviewPhotoTime = 'unknown' | { first: number; last: number };

type CameraPreviewState = {
  backgroundUrl: string;
  bgOpacity: number;
  isClean: boolean;
  isDrawing: boolean;
  isLiveMode: boolean;
  isPreviewMode: boolean;
  isStarting: boolean;
  pendingPreviewMode?: PreviewMode;
  /** Only the 2D region tool owns this request, from setup until the user leaves the tool. */
  pointPreview?: { deviceUuid: string; ready: boolean };
  /** physical camera used by the current preview mode; undefined for single-camera managers */
  previewCameraIndex?: number;
  previewMode: PreviewMode;
  previewPhotoTime?: PreviewPhotoTime;
  supportedPreviewModes: PreviewMode[];
};

export const useCameraPreviewStore = create(
  subscribeWithSelector<CameraPreviewState>(() => ({
    backgroundUrl: '',
    bgOpacity: 1,
    isClean: true,
    isDrawing: false,
    isLiveMode: false,
    isPreviewMode: false,
    isStarting: false,
    previewMode: PreviewMode.REGION,
    supportedPreviewModes: [PreviewMode.REGION],
  })),
);

useCameraPreviewStore.subscribe(
  (state) => state.supportedPreviewModes,
  () => {
    const { pendingPreviewMode, previewMode, supportedPreviewModes } = useCameraPreviewStore.getState();

    if (pendingPreviewMode && !supportedPreviewModes.includes(pendingPreviewMode)) {
      useCameraPreviewStore.setState({ pendingPreviewMode: undefined });
    } else if (pendingPreviewMode == null && !supportedPreviewModes.includes(previewMode)) {
      useCameraPreviewStore.setState({ previewMode: supportedPreviewModes[0] });
    }
  },
  { equalityFn: shallow },
);

/**
 * for updating the camera preview state outside React components
 * @param state Partial<CameraPreviewState>
 * @returns void
 */
export const setCameraPreviewState = (state: Partial<CameraPreviewState>) => {
  useCameraPreviewStore.setState(state);
};
