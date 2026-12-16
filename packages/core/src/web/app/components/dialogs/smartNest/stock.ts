import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import type { WorkareaBoundary } from '@core/app/svgedit/workarea';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { curvedStock } from './curvedStock';
import { InvalidStockError, readStockPaths } from './stockPaths';

export { InvalidStockError };

export interface Stock {
  holes: IPoint[][];
  outline: IPoint[];
}

const reference = 'g.layer[data-ref="1"]';

export const onReferenceLayer = (elem: SVGElement) => Boolean(elem.closest(reference));

const visible = (elem: SVGElement) =>
  (elem.style.display || elem.getAttribute('display')) !== 'none' &&
  !['collapse', 'hidden'].includes(elem.style.visibility || elem.getAttribute('visibility') || '');

// Locked reference layers are useful here. Nothing in that layer will move.
export const stockOptions = (): SVGElement[] => {
  const layers = document.getElementById('svgcontent')?.children;

  return Array.from(layers ?? [])
    .filter(
      (layer): layer is SVGGElement =>
        layer instanceof SVGElement && layer.matches(reference) && isLayerOnCanvas(layer) && visible(layer),
    )
    .flatMap((layer) =>
      Array.from(layer.children).filter(
        (elem): elem is SVGElement =>
          elem instanceof SVGElement &&
          Boolean(elem.id) &&
          elem.matches('path,polygon,rect,ellipse,circle') &&
          visible(elem),
      ),
    );
};

function localRings(elem: SVGElement): IPoint[][] {
  if (elem.matches('circle,ellipse')) {
    // A stock ellipse must be approximated from the inside. Part ellipses use tangents.
    const { height, width, x, y } = getBBox(elem, { ignoreTransform: true });

    if (!(width > 0 && height > 0)) throw new InvalidStockError();

    return [
      Array.from({ length: 96 }, (_, i) => {
        const theta = (i * Math.PI) / 48;

        return { x: x + (width * (1 + Math.cos(theta))) / 2, y: y + (height * (1 + Math.sin(theta))) / 2 };
      }),
    ];
  }

  // Curves can bow into a hole or outside the sheet. Never substitute a box.
  const d = shapePath(elem);

  if (!d || d.length > 512_000) throw new InvalidStockError();

  if (/[ACQST]/i.test(d)) return curvedStock(d);

  if (!/^[MLHVZ0-9e+.,\s-]+$/i.test(d)) throw new InvalidStockError();

  return readStockPaths(d).map((path) => path.segments.map(({ point: { x, y } }) => ({ x, y })));
}

export function readStock(elem: SVGElement, area: WorkareaBoundary): Stock {
  try {
    if (
      !stockOptions().includes(elem) ||
      elem.matches('[data-group-ids],[mask],[clip-path],[data-clipRect]') ||
      elem.style.clipPath ||
      elem.style.mask ||
      elem.style.transform ||
      elem.parentElement?.style.transform
    ) {
      throw new InvalidStockError();
    }

    const { a, b, c, d, e, f } = matrixToCanvas(elem);

    if (!Number.isFinite(a * d - b * c) || a * d === b * c) throw new InvalidStockError();

    const [outline, ...holes] = localRings(elem).map((ring) =>
      ring.map(({ x, y }) => ({ x: a * x + c * y + e, y: b * x + d * y + f })),
    );

    if (outline.some(({ x, y }) => !(x >= area.minX && x <= area.maxX && y >= area.minY && y <= area.maxY))) {
      throw new InvalidStockError();
    }

    return { holes, outline };
  } catch {
    throw new InvalidStockError();
  }
}
