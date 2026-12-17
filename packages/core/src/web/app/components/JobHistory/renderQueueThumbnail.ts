import { fitThumbnailToContent, getThumbnailFrame } from '@core/app/actions/beambox/export/thumbnailFrame';
import { getAddOnInfo } from '@core/app/constants/addOn';
import NS from '@core/app/constants/namespaces';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import workareaManager from '@core/app/svgedit/workarea';
import { getSvgContentActualBBox } from '@core/helpers/file/export/utils/getBBox';
import { prepareArtworkPreview } from '@core/helpers/image/prepareArtworkPreview';

import { getShownCanvasGroups } from '../beambox/CanvasesPanel/getShownCanvasGroups';
import { renderThumbnailSource } from '../beambox/CanvasesPanel/thumbnails/renderCanvasThumbnail';

// A picker preview must never activate a different canvas or modify the job being played.
export async function renderQueueThumbnail(id: string): Promise<null | string> {
  const groups = getShownCanvasGroups(id).filter((group) => group.getAttribute('data-repeat') !== '0');

  if (!groups.length) return null;

  const svg = document.createElementNS(NS.SVG, 'svg');
  const { height, minY, model, width } = workareaManager;
  const currentPosition = useDocumentStore.getState()['enable-job-origin'] && !!getAddOnInfo(model).jobOrigin;
  const fit = fitThumbnailToContent(useGlobalPreferenceStore.getState()['task-thumbnail-scope'], currentPosition);

  for (const group of groups) svg.appendChild(group.cloneNode(true));

  const bounds = fit ? await getSvgContentActualBBox(false, id, 'job').catch(() => null) : null;
  const box = (bounds && getThumbnailFrame(bounds)) ?? { height, width, x: 0, y: minY };
  const scale = 320 / Math.max(box.width, box.height);
  const pixelWidth = Math.max(1, Math.round(box.width * scale));
  const pixelHeight = Math.max(1, Math.round(box.height * scale));

  svg.setAttribute('viewBox', [box.x, box.y, box.width, box.height].join(' '));
  svg.setAttribute('width', String(pixelWidth));
  svg.setAttribute('height', String(pixelHeight));
  await prepareArtworkPreview(svg);

  return renderThumbnailSource({
    height: pixelHeight,
    isEmpty: false,
    svg: new XMLSerializer().serializeToString(svg),
    width: pixelWidth,
  });
}
