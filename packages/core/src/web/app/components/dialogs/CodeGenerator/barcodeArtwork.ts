import type { Options } from 'jsbarcode';
import JsBarcode from 'jsbarcode';

import NS from '@core/app/constants/namespaces';

// JsBarcode draws these codes as separate groups and rounds each group's
// advance up to whole pixels. Keep the exact number of modules between guards.
const guardedModules: Record<string, number[]> = {
  EAN8: [3, 28, 5, 28, 3],
  EAN13: [3, 42, 5, 42, 3],
  UPC: [10, 35, 5, 35, 10],
  UPCE: [3, 42, 6],
};

const positionGroups = (svg: SVGSVGElement, options: Options, modules: number[], pitch: number) => {
  const groups = svg.querySelectorAll('g');
  const format = options.format;
  // Extra caption-only groups hold the side digits in their quiet zones.
  const counts =
    options.displayValue && format !== 'EAN8' ? (format === 'EAN13' ? [12, ...modules] : [8, ...modules, 8]) : modules;

  if (groups.length !== counts.length) return;

  const left = options.marginLeft ?? options.margin ?? 10;
  const top = options.marginTop ?? options.margin ?? 10;
  let offset = 0;

  groups.forEach((group, index) => {
    group.setAttribute('transform', `translate(${left + offset * pitch}, ${top})`);
    offset += counts[index];
  });

  const width = left + offset * pitch + (options.marginRight ?? options.margin ?? 10);
  const height = Number.parseFloat(svg.getAttribute('height')!);

  svg.setAttribute('width', `${width}px`);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

  if (svg.firstElementChild?.localName === 'rect') svg.firstElementChild.setAttribute('width', String(width));
};

// Use the same rendering rules for the preview and regenerated variable labels.
export function renderBarcode(element: Element, value: string, options: Options = {}) {
  const format = options.format ?? 'CODE128';

  // Pharmacode parses a numeric prefix. CODE128 treats some high bytes as
  // control instructions, even when the user typed an ordinary accented letter.
  if ((format === 'pharmacode' && !/^\d+$/.test(value)) || (format.startsWith('CODE128') && /\P{ASCII}/u.test(value))) {
    throw new Error('Invalid barcode content');
  }

  const modules = guardedModules[format];
  // Guard height otherwise depends on controls hidden when captions are off.
  const rendered = modules && options.displayValue === false ? { ...options, fontSize: 20, textMargin: 2 } : options;

  JsBarcode(element, value, rendered);

  if (element instanceof SVGSVGElement) {
    const pitch = options.width ?? 2;

    if (modules && !Number.isInteger(pitch)) positionGroups(element, options, modules, pitch);

    if (options.displayValue) {
      for (const caption of element.querySelectorAll('text')) {
        caption.setAttributeNS(NS.XML, 'xml:space', 'preserve');
      }
    }
  }

  return {
    height: Number.parseFloat(element.getAttribute('height') ?? ''),
    width: Number.parseFloat(element.getAttribute('width') ?? ''),
  };
}

export interface ArtworkSize {
  height: number;
  width: number;
}

// JsBarcode's first rectangle is the quiet-zone background. Ordinary imports
// keep only the groups, including any translations between EAN guard bars.
export function measureArtwork(
  element: Element,
  viewport: ArtworkSize,
  inverted: boolean,
  caption: boolean,
): ArtworkSize {
  if ((inverted && !caption) || !(element instanceof SVGSVGElement) || !element.getBBox) return viewport;

  const background = element.firstElementChild;

  if (background?.tagName !== 'rect') return viewport;

  background.remove();
  try {
    const { height, width, y } = element.getBBox();

    // JsBarcode stops at the baseline plus the quiet zone. A large caption's
    // descenders can extend below it. Reuse the artwork measurement.
    if (caption && y + height > viewport.height) {
      viewport.height = y + height;
      element.setAttribute('height', `${viewport.height}px`);
      element.setAttribute('viewBox', `0 0 ${viewport.width} ${viewport.height}`);
      background.setAttribute('height', String(viewport.height));
    }

    return !inverted && width > 0 && height > 0 ? { height, width } : viewport;
  } finally {
    element.prepend(background);
  }
}
