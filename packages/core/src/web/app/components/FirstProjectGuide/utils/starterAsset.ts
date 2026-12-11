import { fullColorModulesArray } from '@core/app/constants/layer-module/layer-modules';
import NS from '@core/app/constants/namespaces';

import type { RasterArtwork, StarterPack } from '../types';

import { createAbortError } from './errors';
import { decodePngDataUrl, pngSize, toArrayBuffer } from './raster';

/**
 * Reads a file bundled with the app (desktop: next to the app over file://, web: the build's static
 * resources). XHR rather than fetch, because Chromium's fetch refuses file:// URLs.
 */
export const readBundledAsset = (path: string, signal: AbortSignal): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const onAbort = () => request.abort();

    request.open('GET', path, true);
    request.responseType = 'arraybuffer';
    request.onload = () => {
      signal.removeEventListener('abort', onAbort);

      // a bundled file loads over file:// on desktop, which reports status 0 on success
      if (request.status !== 0 && (request.status < 200 || request.status >= 300)) {
        reject(new Error(`Starter asset request failed with status ${request.status}`));
      } else {
        resolve(request.response as ArrayBuffer);
      }
    };
    request.onerror = () => reject(new Error('Starter asset request failed'));
    request.onabort = () => reject(createAbortError());

    if (signal.aborted) {
      reject(createAbortError());

      return;
    }

    signal.addEventListener('abort', onAbort, { once: true });
    request.send();
  });

export const sha256Hex = async (data: ArrayBuffer): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', data);

  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const DRAWABLE = 'path, rect, circle, ellipse, line, polyline, polygon';
// raster images, fonts, references to other files and anything that runs: none belongs in a starter
const FORBIDDEN = 'image, text, use, foreignObject, script';
const printModules = new Set<string>(fullColorModulesArray.map(String));

/**
 * The artwork contract (PRD §8), checked on the verified bytes before anything reaches the canvas:
 * an SVG whose layers are exactly `layers`, each visible, drawn with plain shapes and not a print
 * layer; no image, text, reference, script or rotary setting.
 */
export const isValidStarterSvg = (svg: string, layers: string[]): boolean => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;

  if (root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return false;

  if (root.querySelector(FORBIDDEN)) return false;

  if (['1', 'true'].includes(root.getAttribute('data-rotary_mode') ?? '')) return false;

  const layerElements = Array.from(root.querySelectorAll('g.layer'));

  if (layerElements.length !== layers.length) return false;

  return layerElements.every(
    (layer, index) =>
      layer.querySelector(':scope > title')?.textContent === layers[index] &&
      layer.getAttribute('display') !== 'none' &&
      !printModules.has(layer.getAttribute('data-module') ?? '') &&
      !!layer.querySelector(DRAWABLE),
  );
};

/** Scene units can come back from the canvas with float noise; the picture's size may not otherwise change */
export const SIZE_TOLERANCE = 0.01;

/** The image's own href, either spelling */
export const hrefOf = (image: Element): null | string =>
  image.getAttributeNS(NS.XLINK, 'href') ?? image.getAttribute('xlink:href') ?? image.getAttribute('href');

/** The href is the pack's PNG: a data URL whose bytes have the reviewed size and digest */
export const matchesPicture = async (href: null | string, picture: RasterArtwork['picture']): Promise<boolean> => {
  const bytes = decodePngDataUrl(href);
  const size = bytes && pngSize(bytes);

  if (!bytes || !size || size.width !== picture.width || size.height !== picture.height) return false;

  return (await sha256Hex(toArrayBuffer(bytes))) === picture.sha256.toLowerCase();
};

// anything that runs, links out, carries fonts or draws something else: none belongs in a raster starter
const RASTER_FORBIDDEN =
  'script, foreignObject, use, text, a, style, iframe, object, embed, audio, video, animate, animateMotion, animateTransform, set, svg svg';
const sameNumber = (value: null | string, expected: number) => value !== null && Number(value) === expected;

/**
 * The raster contract of a `bm2-example-raster` pack (PRD §8 "SVG / import"), checked on the
 * verified bytes before anything reaches the canvas: one visible layer with the pack's name and
 * reviewed settings, holding its colour filter and exactly one image, nothing outside that layer,
 * no active content, links or event handlers, rotary off, and the image an untransformed embedded
 * PNG of the reviewed size whose bytes are the pack's picture.
 */
export const checkRasterStarterSvg = async (svg: string, pack: StarterPack): Promise<boolean> => {
  const { artwork, recipe } = pack;

  if (artwork?.kind !== 'bm2-example-raster' || !recipe || pack.layers.length !== 1) return false;

  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;

  if (root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return false;

  if (root.querySelector(RASTER_FORBIDDEN)) return false;

  const elements = [root, ...Array.from(root.querySelectorAll('*'))];

  if (elements.some((element) => Array.from(element.attributes).some(({ name }) => /^on/i.test(name)))) return false;

  if (['1', 'true'].includes(root.getAttribute('data-rotary_mode') ?? '')) return false;

  if (root.getAttribute('data-workarea') !== pack.model || root.getAttribute('data-engrave_dpi') !== recipe.dpi) {
    return false;
  }

  // the layer is the only thing in the document
  const [layer, ...others] = Array.from(root.children);

  if (!layer || others.length || !layer.matches('g.layer') || layer.getAttribute('display') === 'none') return false;

  if (
    layer.querySelector(':scope > title')?.textContent !== pack.layers[0] ||
    layer.getAttribute('data-module') !== String(recipe.module) ||
    !sameNumber(layer.getAttribute('data-strength'), recipe.power) ||
    !sameNumber(layer.getAttribute('data-speed'), recipe.speed) ||
    !sameNumber(layer.getAttribute('data-repeat'), recipe.passes) ||
    !sameNumber(layer.getAttribute('data-airAssist'), recipe.airAssist)
  ) {
    return false;
  }

  // inside it: its title, the layer colour's own filter (a colour matrix only) and the image
  const filterId = `filter${layer.getAttribute('data-color')}`;
  const children = Array.from(layer.children);
  const images = children.filter((child) => child.tagName === 'image');
  const isKnownPart = (child: Element) =>
    child.tagName === 'title' ||
    child.tagName === 'image' ||
    (child.tagName === 'filter' &&
      child.id === filterId &&
      Array.from(child.children).every((primitive) => primitive.tagName === 'feColorMatrix'));

  if (images.length !== 1 || !children.every(isKnownPart)) return false;

  const [image] = images;
  const filter = image.getAttribute('filter');

  if (
    image.hasAttribute('transform') ||
    (filter !== null && filter !== `url(#${filterId})`) ||
    image.getAttribute('data-shading') !== String(recipe.shading) ||
    Math.abs(Number(image.getAttribute('width')) - artwork.sizeUnits) > SIZE_TOLERANCE ||
    Math.abs(Number(image.getAttribute('height')) - artwork.sizeUnits) > SIZE_TOLERANCE
  ) {
    return false;
  }

  return matchesPicture(hrefOf(image), artwork.picture);
};
