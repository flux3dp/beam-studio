import constant from '@core/app/actions/beambox/constant';
import { useCanvasesStore } from '@core/app/stores/canvases/canvasesStore';
import { isLayerOnCanvas } from '@core/app/svgedit/canvases/scope';
import { shapePath } from '@core/app/svgedit/dashes/geometry';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { getBBox } from '@core/app/svgedit/utils/getBBox';
import type { WorkareaBoundary } from '@core/app/svgedit/workarea';
import workareaManager from '@core/app/svgedit/workarea';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { curvedStock } from './curvedStock';
import { InvalidStockError, readStockPaths } from './stockPaths';

export { InvalidStockError };

export interface Stock {
  holes: IPoint[][];
  outline: IPoint[];
}

export interface CustomStock {
  isCurrent: () => boolean;
  kind: 'custom';
  stock: Stock;
}

// The work area is mutable and may have a non-zero or negative origin.
export function customStock(width: number, height: number): CustomStock | undefined {
  const { activeCanvasId } = useCanvasesStore.getState();
  const { maxX, maxY, minX, minY } = workareaManager.boundary;
  const right = minX + width;
  const bottom = minY + height;

  if (!(right > minX && right <= maxX && bottom > minY && bottom <= maxY)) return;

  return {
    isCurrent: () => {
      const area = workareaManager.boundary;

      return (
        activeCanvasId === useCanvasesStore.getState().activeCanvasId &&
        area.minX === minX &&
        area.minY === minY &&
        area.maxX === maxX &&
        area.maxY === maxY
      );
    },
    kind: 'custom',
    stock: {
      holes: [],
      outline: [
        { x: minX, y: minY },
        { x: right, y: minY },
        { x: right, y: bottom },
        { x: minX, y: bottom },
      ],
    },
  };
}

export interface Dimensions {
  height: string;
  inch: boolean;
  width: string;
}

const scale = (inch: boolean) => constant.dpmm * (inch ? 25.4 : 1);
// Round down so a full-bed measurement still fits when entered in inches.
const formatDimension = (length: number, inch: boolean) => String(Math.floor((length / scale(inch)) * 1000) / 1000);

export const parseDimension = (text: string, inch: boolean) =>
  /^\s*(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*$/.test(text) ? Number(text.replace(',', '.')) * scale(inch) : Number.NaN;

// Keep the exact physical stock if the user switches display units in the
// editor. Converted strings are only committed on the next explicit edit.
export function displayDimensions(draft: Dimensions, inch: boolean): Dimensions {
  if (draft.inch === inch) return draft;

  const convert = (text: string) => {
    const value = parseDimension(text, draft.inch);

    return Number.isFinite(value) ? formatDimension(value, inch) : text;
  };

  return { height: convert(draft.height), inch, width: convert(draft.width) };
}

export function sizeLimit(inch: boolean) {
  const { maxX, maxY, minX, minY } = workareaManager.boundary;

  return { height: formatDimension(maxY - minY, inch), inch, width: formatDimension(maxX - minX, inch) };
}

export const sheetFromSize = ({ height, inch, width }: Dimensions) =>
  customStock(parseDimension(width, inch), parseDimension(height, inch));

const reference = 'g.layer[data-ref="1"],g.layer[data-ref="true"]';
const temporary = 'g[data-tempgroup="true"]';

export function stockLayer(elem: SVGElement) {
  const original = elem.getAttribute('data-original-layer');

  return original && elem.parentElement?.matches(temporary)
    ? layerManager.getLayerElementByName(original)
    : elem.closest<SVGGElement>('g.layer');
}

export const onReferenceLayer = (elem: SVGElement) => Boolean(stockLayer(elem)?.matches(reference));

const visible = (elem: SVGElement) =>
  (elem.style.display || elem.getAttribute('display')) !== 'none' &&
  !['collapse', 'hidden'].includes(elem.style.visibility || elem.getAttribute('visibility') || '');

const locked = '.lock,[data-lock="true"]';

const clipped = (elem: SVGElement) =>
  elem.matches('[data-group-ids],[mask],[clip-path],[data-clipRect]') ||
  elem.style.clipPath ||
  elem.style.mask ||
  elem.style.transform ||
  elem.parentElement?.style.transform;

export function movable(elem: SVGElement) {
  const layer = stockLayer(elem);

  return (
    elem.isConnected &&
    visible(elem) &&
    !elem.matches(locked + ',[data-imageborder]') &&
    (!layer || (isLayerOnCanvas(layer) && visible(layer) && !layer.matches(locked + ',' + reference)))
  );
}

function layerClipped(elem: SVGElement) {
  const layer = stockLayer(elem);

  if (!layer) return false;

  const clip = (layer.style.clipPath || layer.getAttribute('clip-path') || 'none').replaceAll(/["']/g, '');
  const mask = layer.style.mask || layer.getAttribute('mask') || 'none';

  // The editor's scene mask just clips the layer to the work area. Other
  // clips and masks may hide material we would otherwise count as usable.
  return layer.hasAttribute('data-clipRect') || mask !== 'none' || (clip !== 'none' && clip !== 'url(#scene_mask)');
}

function canChoose(elem: SVGElement) {
  if (!elem.id || !elem.matches('path,polygon,rect,ellipse,circle') || !visible(elem)) return false;

  const layer = stockLayer(elem);

  if (!layer || !isLayerOnCanvas(layer) || !visible(layer)) return false;

  // Locked reference layers remain available as fixed material. Keep their
  // existing choices so an invalid reference can be explained in the panel.
  if (layer.matches(reference)) return true;

  if (layer.matches(locked) || elem.matches(locked + ',[data-imageborder]') || clipped(elem) || layerClipped(elem)) {
    return false;
  }

  // A cheap closure check like the image mask picker. Validate topology and
  // fit only for the chosen object, not every path on a large drawing.
  const data = shapePath(elem).trim();

  return !!data && data.length <= 512_000 && data.split(/(?=[mM])/).every((ring) => /[zZ]\s*$/.test(ring));
}

// A temporary selection lives next to the layers. Reading its members must
// leave the selection and the order of objects in the drawing intact.
export const stockOptions = (): SVGElement[] => {
  const root = document.getElementById('svgcontent');

  return Array.from(root?.children ?? [])
    .filter((group) => group.matches('g.layer,' + temporary))
    .flatMap((group) =>
      Array.from(group.children).filter((elem): elem is SVGElement => elem instanceof SVGElement && canChoose(elem)),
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
      !elem.isConnected ||
      elem.parentElement?.parentElement?.id !== 'svgcontent' ||
      !elem.parentElement.matches('g.layer,' + temporary) ||
      !canChoose(elem) ||
      clipped(elem) ||
      layerClipped(elem)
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
