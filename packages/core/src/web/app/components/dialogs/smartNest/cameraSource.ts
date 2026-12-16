import previewModeBackgroundDrawer from '@core/app/actions/beambox/preview-mode-background-drawer';
import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import workareaManager from '@core/app/svgedit/workarea';
import { detectContours } from '@core/helpers/contour/detectContours';

import { readEdgePhoto, supportedEdges } from './cameraEdges';
import { cameraSheets } from './cameraStock';

const localPhoto = /^(blob:|data:image\/)/;

export async function scanCamera(signal: AbortSignal) {
  const { backgroundUrl } = useCameraPreviewStore.getState();
  const { activeCanvasId } = useCanvasesStore.getState();
  const { model, modelHeight: height, width } = workareaManager;
  // WorkareaManager updates the same boundary object in place.
  const boundary = { ...workareaManager.boundary };
  const isCurrent = () => {
    const photo = useCameraPreviewStore.getState();

    return (
      !signal.aborted &&
      !photo.isClean &&
      !photo.isDrawing &&
      !photo.isLiveMode &&
      backgroundUrl === photo.backgroundUrl &&
      activeCanvasId === useCanvasesStore.getState().activeCanvasId &&
      workareaManager.model === model &&
      workareaManager.width === width &&
      workareaManager.modelHeight === height &&
      (['minX', 'minY', 'maxX', 'maxY'] as const).every((key) => boundary[key] === workareaManager.boundary[key])
    );
  };

  if (!isCurrent() || !localPhoto.test(backgroundUrl)) throw new Error('No current camera preview');

  // Respect camera masks and stitched regions, just as Auto Fit does.
  const url = await previewModeBackgroundDrawer.getCameraCanvasUrl();

  if (!isCurrent() || !localPhoto.test(url)) throw new Error('Invalid camera preview');

  const response = await fetch(url, { signal });

  if (!response.ok) throw new Error('Cannot read the current camera preview');

  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const image = { height: bitmap.height, width: bitmap.width };

  const partial = !previewModeBackgroundDrawer.isFullWorkareaDrawn;
  let photo: ImageData | undefined;

  try {
    if (!isCurrent()) throw new Error('Camera changed');

    photo = readEdgePhoto(bitmap);
  } finally {
    bitmap.close();
  }

  const contours = await detectContours(blob, { isSplicingImg: partial });

  if (!isCurrent()) throw new Error('Camera changed');

  if (contours.length > 256 || contours.reduce((count, c) => count + c.contour.length, 0) > 32768) {
    throw new Error('Camera contours too complex');
  }

  const sheets = cameraSheets(
    photo && contours.length > 1 ? supportedEdges(contours, image, photo) : contours,
    image,
    { height, width },
    boundary,
    (points) => partial && previewModeBackgroundDrawer.isPolygonCutByPreviewEdge(points),
    isCurrent,
  );

  return { height, isCurrent, sheets, url, width };
}
