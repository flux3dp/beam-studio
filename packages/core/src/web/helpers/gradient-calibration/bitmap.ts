import NS from '@core/app/constants/namespaces';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { bitmapSource, originalUrl } from '@core/app/svgedit/bitmapInstances/model';
import { captureImportDestination } from '@core/app/svgedit/operations/import/vectorImport/destination';
import {
  hasInlineGeometry,
  hasRenderedTransform,
  renderedLocalMatrix,
} from '@core/app/svgedit/utils/renderedLocalMatrix';
import { isBitmapProcessing } from '@core/helpers/image/bitmapProcessing';
import { blobToDataUrl } from '@core/helpers/image/originalColors';
import { loadPreviewImage, previewCanvasBlob } from '@core/helpers/image/previewImage';
import { canUseSelectedBitmap } from '@core/helpers/image/selectedBitmap';

import type { Output } from './editor';
import { insertLayers } from './editor';
import { onGradientLayer } from './eligibility';
import { loadProfiles } from './library';
import type { Mapping, Raster } from './mapping';
import { density, paint } from './mapping';
import type { Profile } from './model';
import { limits, validSetting } from './model';

function context(width: number, height: number) {
  const canvas = document.createElement('canvas');

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');

  if (!ctx) throw new Error('image');

  return ctx;
}

// Keep one byte per pixel for all previews and output. Bound readback memory
// and allow the dialog to close during a large decode.
async function raster(image: HTMLImageElement, signal: AbortSignal): Promise<Raster> {
  const { naturalHeight: height, naturalWidth: width } = image;
  const data = new Uint8Array(width * height);
  const rows = Math.min(height, Math.floor(1048576 / width));
  const ctx = context(width, rows);

  try {
    for (let y = 0; y < height; y += rows) {
      if (y > 0) await new Promise((resolve) => setTimeout(resolve, 0));

      if (signal.aborted) throw new Error('aborted');

      const count = Math.min(rows, height - y);

      ctx.clearRect(0, 0, width, count);
      ctx.drawImage(image, 0, y, width, count, 0, 0, width, count);
      data.set(density(ctx.getImageData(0, 0, width, count).data), y * width);
    }

    return { data, height, width };
  } finally {
    ctx.canvas.width = 0;
  }
}

const signature = (elem: Element) => Array.from(elem.attributes, (a) => [a.name, a.value] as const);
const unchanged = (elem: Element, attrs: ReturnType<typeof signature>) =>
  attrs.length === elem.attributes.length && attrs.every(([k, v]) => elem.getAttribute(k) === v);

export function captureBitmap(elem: SVGElement) {
  const parent = elem.parentElement;
  const source = bitmapSource(elem);
  const model = useDocumentStore.getState().workarea;
  const moduleId = limits().moduleId;

  if (!source || !onGradientLayer(elem) || !canUseSelectedBitmap(elem) || isBitmapProcessing(elem)) {
    throw new Error('image');
  }

  const { isCurrent } = captureImportDestination();
  const initial = signature(elem);
  const url = originalUrl(elem);
  const sourceAttrs = source !== elem ? signature(source) : null;

  // Keep the placement on the canvas, never the symbol definition or its ID.
  const frame = document.createElementNS(NS.SVG, 'image');

  for (const name of ['x', 'y', 'width', 'height', 'transform', 'preserveAspectRatio']) {
    const value = elem.getAttribute(name);

    if (value !== null) frame.setAttribute(name, value);
  }

  // CSS geometry overrides attributes. Resolve it before moving to an independent layer.
  if (hasInlineGeometry(elem)) {
    const box = (elem as SVGGraphicsElement).getBBox();

    if (!(box.width > 0 && box.height > 0)) throw new Error('image');

    for (const key of ['x', 'y', 'width', 'height'] as const) frame.setAttribute(key, String(box[key]));
  }

  if (hasRenderedTransform(elem)) {
    const { a, b, c, d, e, f } = renderedLocalMatrix(elem);

    frame.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${e} ${f})`);
  }

  if (elem.localName === 'use') frame.setAttribute('preserveAspectRatio', 'none');

  if (!/^(?:blob:|data:image\/(?:png|jpe?g|bmp|webp|gif);base64,)/i.test(url)) throw new Error('image');

  const check = () => {
    if (
      !isCurrent() ||
      elem.parentElement !== parent ||
      !unchanged(elem, initial) ||
      !canUseSelectedBitmap(elem) ||
      !onGradientLayer(elem) ||
      isBitmapProcessing(elem) ||
      source !== bitmapSource(elem) ||
      (sourceAttrs && !unchanged(source, sourceAttrs)) ||
      model !== useDocumentStore.getState().workarea ||
      moduleId !== limits().moduleId
    ) {
      throw new Error('stale');
    }
  };

  return { check, elem, frame, url };
}

export async function prepareBitmap(elem: SVGElement, signal: AbortSignal) {
  const capture = captureBitmap(elem);
  const image = await loadPreviewImage(capture.url);

  capture.check();

  if (
    image.naturalWidth * image.naturalHeight > 16777216 ||
    Math.max(image.naturalWidth, image.naturalHeight) > 16384
  ) {
    throw new Error('large');
  }

  const source = await raster(image, signal);
  const scale = Math.min(1, 640 / Math.max(source.width, source.height));
  const preview = {
    height: Math.max(1, Math.round(source.height * scale)),
    width: Math.max(1, Math.round(source.width * scale)),
  };

  capture.check();

  return { capture, preview, source };
}

export type Prepared = Awaited<ReturnType<typeof prepareBitmap>>;

export async function applyMapping(
  { capture, source }: Prepared,
  profile: Profile,
  mapping: Mapping,
  progress: (step: number) => void,
  signal: AbortSignal,
) {
  const check = () => {
    if (signal.aborted) throw new Error('aborted');

    capture.check();
  };

  check();

  const { data, height, width } = source;

  if (!data.some((tone) => mapping.command[tone] > 0)) throw new Error('empty');

  const ctx = context(width, height);
  const outputs: Output[] = [];
  const pixels = ctx.createImageData(width, height);

  for (const { index } of mapping.passes) {
    const setting = profile.chart.settings[index];

    if (!validSetting(setting)) throw new Error('settings');

    check();
    paint(pixels.data, data, mapping, 'mapped', index);
    ctx.putImageData(pixels, 0, 0);

    const result = await previewCanvasBlob(ctx.canvas);

    if (signal.aborted) throw new Error('aborted');

    const url = await blobToDataUrl(result);

    if (signal.aborted) throw new Error('aborted');

    outputs.push({ index, pixels: url, setting });
    progress(outputs.length);
  }
  ctx.canvas.width = 0;
  check();

  const saved = loadProfiles().find((p) => p.id === profile.id);

  if (!saved || JSON.stringify(saved) !== JSON.stringify(profile)) throw new Error('stale');

  insertLayers(profile.name, outputs, capture.frame, capture.elem);
}
