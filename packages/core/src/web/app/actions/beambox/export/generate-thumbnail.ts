import { renderInnerEngravingThumbnail } from '@core/app/components/beambox/InnerEngraving/utils/thumbnail';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import findDefs from '@core/app/svgedit/utils/findDef';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import { getSvgContentActualBBox } from '@core/helpers/file/export/utils/getBBox';
import { embedImageBlobs } from '@core/helpers/image/embedImageBlobs';
import { blobToDataUrl } from '@core/helpers/image/originalColors';

import { fitThumbnailToContent, getThumbnailFrame, MAX_THUMBNAIL_SIZE } from './thumbnailFrame';

type Target = 'monitor' | 'preview';

const toUrls = async (canvas: HTMLCanvasElement | OffscreenCanvas): Promise<string[]> => {
  const blob =
    'convertToBlob' in canvas
      ? await canvas.convertToBlob()
      : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));

  if (!blob) throw new Error('Failed to encode the task thumbnail');

  return [await blobToDataUrl(blob), URL.createObjectURL(blob)];
};

const fetchThumbnail = async (target: Target): Promise<string[]> => {
  // the job's own canvas is the 3D one: svgcontent holds only the flat projection rects, and a
  // machine panel showing their outlines would tell the operator nothing about what is being cut
  if (isInnerEngravingActive()) {
    const canvas = await renderInnerEngravingThumbnail(MAX_THUMBNAIL_SIZE);

    // falls through to the 2D path when the 3D render is unavailable: a thumbnail of outlines is
    // still better than sending a job with none
    if (canvas) return toUrls(canvas);
  }

  function cloneAndModifySvg(svg: SVGSVGElement) {
    const defs = findDefs();
    const clonedSvg = svg.cloneNode(true) as unknown as SVGSVGElement;
    const clonedContent = clonedSvg.querySelector('#svgcontent');

    // the job's picture is the active canvas of a multi-canvas document
    if (clonedContent) {
      pruneToCanvas(clonedContent);
      clonedContent.querySelectorAll(':scope > g.layer[data-repeat="0"]').forEach((layer) => layer.remove());
    }

    clonedSvg.appendChild(defs.cloneNode(true));
    clonedSvg.querySelectorAll('text').forEach((text) => text.remove());
    clonedSvg.querySelector('#selectorParentGroup')?.remove();
    clonedSvg.querySelector('#canvasBackground #previewSvg')?.remove();
    clonedSvg.querySelector('#canvasBackground #previewBoundary')?.remove();
    clonedSvg.querySelector('#canvasBackground #guidesLines')?.remove();
    clonedSvg.querySelector('#canvasBackground #workarea-boundary')?.remove();

    const canvasBackground = clonedSvg.querySelector('#canvasBackground');

    if (canvasBackground) {
      canvasBackground.setAttribute('overflow', 'visible');
      Array.from(canvasBackground.children).forEach((child) => {
        child.setAttribute('overflow', 'visible');
      });
    }

    return clonedSvg;
  }

  function cropAndDrawOnCanvas(img: HTMLImageElement, frame: ReturnType<typeof getThumbnailFrame>) {
    // A preview can be opened while Three.js is still drawing. Encode the
    // one-shot PNG outside that graphics queue, without a synchronous readback.
    let offscreen: null | OffscreenCanvasRenderingContext2D = null;

    if (
      target === 'preview' &&
      typeof OffscreenCanvas === 'function' &&
      typeof OffscreenCanvas.prototype.convertToBlob === 'function'
    ) {
      try {
        offscreen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
      } catch {
        // An embedded browser can expose the API but deny a 2D context.
      }
    }

    const ctx = offscreen ?? document.createElement('canvas').getContext('2d')!;
    const { canvas } = ctx;

    if (frame) {
      canvas.width = frame.pixelWidth;
      canvas.height = frame.pixelHeight;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    } else {
      const svgRoot = document.getElementById('svgroot')! as unknown as SVGSVGElement;
      const rootWidth = Number.parseFloat(svgRoot.getAttribute('width') ?? '0');
      const rootHeight = Number.parseFloat(svgRoot.getAttribute('height') ?? '0');
      const ratio = img.width / rootWidth;
      const W = ratio * rootWidth;
      const H = ratio * rootHeight;
      const canvasBackground = document.getElementById('canvasBackground')!;
      const canvasBackgroundRect = document.getElementById('canvasBackgroundRect')!;
      const w = ratio * Number.parseFloat(canvasBackground.getAttribute('width') ?? '0');
      const h = ratio * Number.parseFloat(canvasBackground.getAttribute('height') ?? '0');
      const offsetY = ratio * Number.parseFloat(canvasBackgroundRect.getAttribute('y') ?? '0');
      const x = -(W - w) / 2;
      const y = -(H - h) / 2 - offsetY;

      canvas.width = Math.min(w, MAX_THUMBNAIL_SIZE);
      canvas.height = Math.ceil(h * (canvas.width / w));

      ctx.drawImage(img, -x, -y, w, h, 0, 0, canvas.width, canvas.height);
    }

    return canvas;
  }

  const svg = cloneAndModifySvg(document.getElementById('svgroot') as unknown as SVGSVGElement);
  const content = svg.querySelector('#svgcontent');
  const scope = useGlobalPreferenceStore.getState()['task-thumbnail-scope'];
  const currentPosition =
    useDocumentStore.getState()['enable-job-origin'] && !!getAddOnInfo(workareaManager.model).jobOrigin;
  let frame: ReturnType<typeof getThumbnailFrame> = null;

  if (content && fitThumbnailToContent(scope, currentPosition)) {
    try {
      frame = getThumbnailFrame(await getSvgContentActualBBox(false, undefined, 'job'));
    } catch (error) {
      // A failed pass-through image measurement must not prevent sending the job.
      console.warn('Could not measure job for thumbnail', error);
    }

    if (frame) {
      // Render the artwork at output resolution, independent of editor zoom and grid visibility.
      const { height, pixelHeight, pixelWidth, width, x, y } = frame;

      svg.querySelector('#canvasBackground')?.remove();
      svg.setAttribute('width', String(pixelWidth));
      svg.setAttribute('height', String(pixelHeight));
      content.setAttribute('x', '0');
      content.setAttribute('y', '0');
      content.setAttribute('width', String(pixelWidth));
      content.setAttribute('height', String(pixelHeight));
      content.setAttribute('viewBox', [x, y, width, height].join(' '));
    }
  }

  // Browsers block nested blob URLs when the snapshot itself is decoded as an image.
  const images = svg.querySelectorAll('image');

  if (images.length) {
    try {
      await embedImageBlobs(Array.from(images));
    } catch (error) {
      console.warn('Could not embed a local bitmap in the job thumbnail', error);
    }
  }

  // The isolated snapshot already includes the definitions and active canvas.
  // Avoid cloning it again and percent-encoding multi-megabyte path data.
  const url = URL.createObjectURL(new Blob([svg.outerHTML], { type: 'image/svg+xml' }));

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();

      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to render the task thumbnail'));
      img.src = url;
    });

    return toUrls(cropAndDrawOnCanvas(image, frame));
  } finally {
    URL.revokeObjectURL(url);
  }
};

const generateThumbnail = async (
  target: Target = 'monitor',
): Promise<{
  thumbnail: string;
  thumbnailBlobURL: string;
}> => {
  const [thumbnail, thumbnailBlobURL] = await fetchThumbnail(target);

  return { thumbnail, thumbnailBlobURL };
};

export default generateThumbnail;
