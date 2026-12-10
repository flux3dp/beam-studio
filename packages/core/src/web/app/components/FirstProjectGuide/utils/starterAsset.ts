import { fullColorModulesArray } from '@core/app/constants/layer-module/layer-modules';

import { createAbortError } from './errors';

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
