import { pipe } from 'remeda';

import { renderInnerEngravingThumbnail } from '@core/app/components/beambox/InnerEngraving/utils/thumbnail';
import { getFirstCanvasId, pruneToCanvas } from '@core/app/svgedit/canvases/scope';
import { getDepthSources, getPointCloudSources, getStlSources } from '@core/app/svgedit/stl/sources';
import { finishWarp } from '@core/app/svgedit/warp/draft';
import workareaManager from '@core/app/svgedit/workarea';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { prepareArtworkPreview } from '@core/helpers/image/prepareArtworkPreview';
import { collectRotarySources } from '@core/helpers/image/rotarySource';
import svgStringToCanvas from '@core/helpers/image/svgStringToCanvas';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { getSvgContentActualBBox } from './getBBox';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const generateBeamThumbnail = async (): Promise<ArrayBuffer | null> => {
  // an inner engraving document's svgcontent holds nothing but flat projection rects, so the 2D
  // path below would produce a picture of outlines rather than of the work
  if (isInnerEngravingActive()) {
    const canvas = await renderInnerEngravingThumbnail();

    if (!canvas) return null;

    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png', 1.0));

    return blob.arrayBuffer();
  }

  const { maxY, minY, width } = workareaManager;
  const svgContent = document.getElementById('svgcontent') as unknown as SVGSVGElement;
  // the cover of a multi-canvas file is its first canvas, whichever one is being edited
  const coverCanvasId = getFirstCanvasId();
  const clonedSvgContent = svgContent.cloneNode(true) as SVGSVGElement;

  pruneToCanvas(clonedSvgContent, coverCanvasId);

  // A slow pass-through measurement must not pick up a different project's layers or defs.
  const [bbox] = await Promise.all([
    getSvgContentActualBBox(true, coverCanvasId),
    prepareArtworkPreview(clonedSvgContent),
  ]);
  const right = Math.min(bbox.x + bbox.width, width);
  const bottom = Math.min(bbox.y + bbox.height, maxY);

  bbox.x = Math.max(bbox.x, 0);
  bbox.y = Math.max(bbox.y, minY);
  bbox.width = right - bbox.x;
  bbox.height = bottom - bbox.y;

  if (bbox.width <= 0 || bbox.height <= 0) {
    return null;
  }

  const [imageWidth, imageHeight] = pipe(
    // calculate down ratio
    300 / Math.max(bbox.width, bbox.height),
    // calculate image width and height
    (downRatio) => [Math.ceil(bbox.width * downRatio), Math.ceil(bbox.height * downRatio)],
  );
  // Loaded on demand because webFontFaceCss reaches font-funcs, which imports this folder's index.
  const { buildWebFontFaceCss } = await import('@core/helpers/image/webFontFaceCss');
  const fontFaceCss = await buildWebFontFaceCss([clonedSvgContent]);

  const svgString = `
    <svg
      width="${imageWidth}"
      height="${imageHeight}"
      viewBox="${bbox.x} ${bbox.y} ${bbox.width} ${bbox.height}"
      xmlns:svg="http://www.w3.org/2000/svg"
      xmlns="http://www.w3.org/2000/svg"
      xmlns:xlink="http://www.w3.org/1999/xlink"
    >
      ${fontFaceCss}
      ${clonedSvgContent.innerHTML}
    </svg>`;
  const canvas = await svgStringToCanvas(svgString, imageWidth, imageHeight);
  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b!), 'image/png', 1.0);
  });

  return blob.arrayBuffer();
};

/**
 * @param options.thumbnail false leaves the preview block out (the web draft checkpoints, which run
 * every few seconds of editing and are never listed with a preview); the file is otherwise the same
 * @param options.keepEditing true leaves the pen, path node editing and a shape transform as they are (a background capture)
 */
export const generateBeamBuffer = async ({
  keepEditing = false,
  thumbnail = true,
}: { keepEditing?: boolean; thumbnail?: boolean } = {}): Promise<Buffer> => {
  // before the images are collected: a warped photo kept here brings new pixels
  if (!keepEditing) finishWarp();

  // Every block belongs to the same revision. Fetching original pixels can yield to edits or Open.
  const svgString = svgCanvas.getSvgString(
    keepEditing ? { includeFileNotes: true, keepEditing } : { includeFileNotes: true },
  );
  const extras = beamFileHelper.captureProjectExtras();
  const depthSource = getDepthSources();
  const pointCloudSource = getPointCloudSources();
  const stlSource = getStlSources();
  const [imageSource, cover, rotary] = await Promise.all([
    svgCanvas.getImageSource(),
    thumbnail ? generateBeamThumbnail() : undefined,
    svgString.includes(' data-trapezoid="') ? collectRotarySources() : undefined,
  ]);

  if (rotary && Object.keys(rotary).length) extras.rotarySources = rotary;

  return beamFileHelper.generateBeamBuffer(
    svgString,
    imageSource,
    cover ?? undefined,
    stlSource,
    pointCloudSource,
    depthSource,
    extras,
  );
};
