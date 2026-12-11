import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

import { hasPhotoSince, useFirstProjectGuideStore } from './store';

/** Whether the canvas shows a photo taken since focusing was confirmed (Place the image) */
const useFreshPhoto = (): boolean => {
  const placementSince = useFirstProjectGuideStore((state) => state.placementSince);

  // re-read whenever the photo time changes
  useCameraPreviewStore((state) => state.previewPhotoTime);

  return hasPhotoSince(placementSince);
};

export default useFreshPhoto;
