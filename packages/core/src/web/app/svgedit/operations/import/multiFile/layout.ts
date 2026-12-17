import { dpmm } from '@core/app/actions/beambox/constant';
import { getBBoxFromElements } from '@core/app/svgedit/utils/getBBox';
import type { IPoint, IRect } from '@core/interfaces/ISVGCanvas';

import { nestDesigns, readOutline } from './layoutNesting';
import type { MultiFileOptions } from './types';

export interface DesignGeometry extends IRect {
  /** Whole-file perimeter relative to the upper left of the unrotated bounding box. */
  outline?: IPoint[];
}

/** Target upper left corner after clockwise rotation, in editor units. */
export interface DesignPlacement extends IPoint {
  index: number;
  rotation: number;
}

export class OversizedDesignError extends Error {
  constructor(public readonly index: number) {
    super('Design exceeds material size');
    this.name = 'OversizedDesignError';
  }
}

export function withMeasurableLayers<T>(elements: SVGElement[], measure: () => T): T {
  // Hidden source layers still travel with the visible artwork. Chromium cannot measure
  // a display:none group. Restore it synchronously before the browser can paint.
  const hidden = new Set<Element>();

  for (const element of elements) {
    const layer = element.closest('g.layer[display="none"]');

    if (layer) hidden.add(layer);
  }

  try {
    for (const layer of hidden) layer.setAttribute('display', 'inline');

    return measure();
  } finally {
    for (const layer of hidden) layer.setAttribute('display', 'none');
  }
}

export function measureDesign(elements: SVGElement[], nesting: boolean): DesignGeometry {
  return withMeasurableLayers(elements, () => {
    const box = getBBoxFromElements(elements as SVGGraphicsElement[], { ignoreRotation: false });

    if (!Object.values(box).every(Number.isFinite) || (!box.width && !box.height)) {
      throw new Error('Missing artwork bounds');
    }

    return nesting ? { ...box, outline: readOutline(elements, box) } : box;
  });
}

// Allow floating-point noise in browser measurements at the exact sheet edge.
const epsilon = 0.001;

function arrangeRows(
  designs: DesignGeometry[],
  width: number,
  height: number,
  gapX: number,
  gapY: number,
  rotate: boolean,
): DesignPlacement[][] {
  // Equal areas keep the picker order. A 0.01 mm envelope keeps zero-width cuts distinct at gap 0.
  const sorted = designs
    .map(({ height: h, width: w }, index) => ({ area: w * h, h: Math.max(0.1, h), index, w: Math.max(0.1, w) }))
    .sort((a, b) => b.area - a.area);
  const pages: DesignPlacement[][] = [];
  let page: DesignPlacement[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  const fits = (w: number, h: number) => x + w <= width + epsilon && y + h <= height + epsilon;

  for (const { h, index, w } of sorted) {
    const canPlace = () => fits(w, h) || (rotate && fits(h, w));

    if (!canPlace()) {
      x = 0;
      y += rowHeight + gapY;
      rowHeight = 0;
    }

    if (!canPlace()) {
      page = [];
      y = 0;
    }

    if (!canPlace()) throw new OversizedDesignError(index);

    if (!page.length) pages.push(page);

    const turn = !fits(w, h);

    page.push({ index, rotation: turn ? 90 : 0, x, y });
    x += (turn ? h : w) + gapX;
    rowHeight = Math.max(rowHeight, turn ? w : h);
  }

  return pages;
}

export async function planLayout(
  designs: DesignGeometry[],
  options: MultiFileOptions,
  signal?: AbortSignal,
): Promise<DesignPlacement[][]> {
  if (options.mode === 'separate') return designs.map((_, index) => [{ index, rotation: 0, x: 0, y: 0 }]);

  const width = options.width * dpmm;
  const height = options.height * dpmm;
  const gapX = options.gapX * dpmm;
  const gapY = options.gapY * dpmm;

  if (![width, height, gapX, gapY].every(Number.isFinite) || width <= 0 || height <= 0 || gapX < 0 || gapY < 0) {
    throw new Error('Invalid material size or spacing');
  }

  if (!options.nesting) return arrangeRows(designs, width, height, gapX, gapY, false);

  // A single clearance protects the design in every orientation. Retain a known-good
  // layout if the worker is unavailable, times out, or consumes more sheets.
  const spacing = Math.max(gapX, gapY);
  const rows = arrangeRows(designs, width, height, spacing, spacing, true);

  return designs.length < 2 ? rows : nestDesigns(designs, width, height, spacing, rows, signal);
}
