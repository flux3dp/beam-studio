/**
 * The editor-only mask that shows one canvas of a multi-canvas document (docs/prd/multi-canvas.md,
 * "Ownership, switching and editing"). It is a stylesheet in the page, outside the serialized SVG:
 * switching never writes `display`, opacity, lock or repeat on a layer, and a saved file or an
 * exported scene never carries it. Pictures rendered from a serialized copy (thumbnails, the file
 * cover) are not affected by it either, so they choose their layers themselves.
 */
import { CANVAS_ID_ATTR } from './constants';

const STYLE_ID = 'beam-canvas-mask';
const LAYER_SELECTOR = '#svgroot > #svgcontent > g.layer';

const escapeAttributeValue = (value: string): string => value.replace(/["\\]/g, '\\$&');

/**
 * CSS that hides the layer groups of every canvas but `activeCanvasId`, and removes their hit
 * targets. Empty for a single-canvas document, which then renders exactly as before.
 */
export const getCanvasMaskCss = (activeCanvasId: string, firstCanvasId: string, isMultiCanvas: boolean): string => {
  if (!isMultiCanvas) return '';

  const selector =
    activeCanvasId === firstCanvasId
      ? `${LAYER_SELECTOR}[${CANVAS_ID_ATTR}]`
      : `${LAYER_SELECTOR}:not([${CANVAS_ID_ATTR}="${escapeAttributeValue(activeCanvasId)}"])`;

  return `${selector} { display: none !important; pointer-events: none !important; }`;
};

const getStyleElement = (): HTMLStyleElement => {
  let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;

  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }

  return style;
};

export const applyCanvasMask = (css: string): void => {
  const style = document.getElementById(STYLE_ID);

  if (!css && !style) return;

  const element = style ?? getStyleElement();

  if (element.textContent !== css) element.textContent = css;
};

export const getAppliedCanvasMask = (): string => document.getElementById(STYLE_ID)?.textContent ?? '';

/**
 * Run a synchronous measurement (getBBox) as if `css` were the mask, then put the current mask back.
 * Nothing is painted in between, so the user never sees the other canvas.
 */
export const withCanvasMask = <T>(css: string, measure: () => T): T => {
  const previous = getAppliedCanvasMask();

  if (previous === css) return measure();

  applyCanvasMask(css);

  try {
    return measure();
  } finally {
    applyCanvasMask(previous);
  }
};
