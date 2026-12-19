import { is3dProjection } from '@core/app/svgedit/stl/getters';
import type { CropperDimension } from '@core/helpers/image-edit-panel/preprocess';

type Size = Pick<CropperDimension, 'height' | 'width'>;
type Point = Pick<CropperDimension, 'x' | 'y'>;
type Axis = keyof Size;

// Every length except pixelSize is in original pixels, independent of preview and display units.
export interface CustomCrop {
  accepted: boolean;
  bounds: CropperDimension;
  box: CropperDimension;
  center: Point;
  invalid: boolean;
  pixelSize: Size;
  ratio: null | number;
  requested: Size;
  rounded: boolean;
}

export const customPixelSize = (image: SVGImageElement, source: Size): null | Size => {
  if (
    image.tagName !== 'image' ||
    is3dProjection(image) ||
    image.hasAttribute('data-trapezoid') ||
    image.closest('symbol, defs, clipPath, mask, pattern')
  ) {
    return null;
  }

  // The editor's layer clip describes the workspace, not an image crop.
  for (
    let node: Element | null = image;
    node instanceof SVGElement && node.id !== 'svgcontent';
    node = node.parentElement
  ) {
    const clip = (node.style.clipPath || node.getAttribute('clip-path'))?.replaceAll('"', '');
    const mask = node.style.mask || node.style.maskImage || node.getAttribute('mask');

    if (clip && clip !== 'none' && !(node.matches('g.layer') && clip === 'url(#scene_mask)')) return null;

    if (mask && mask !== 'none') return null;

    if (node.getAttribute('transform') || (node.style.transform && node.style.transform !== 'none')) return null;
  }

  const width = Number(image.getAttribute('width')) / source.width;
  const height = Number(image.getAttribute('height')) / source.height;

  // Allow only numeric noise from a proportional placement.
  if (!(width > 0 && height > 0 && Math.abs(width / height - 1) < 1e-6)) return null;

  return { height, width };
};

const midpoint = ({ height, width, x, y }: CropperDimension) => ({ x: x + width / 2, y: y + height / 2 });

export const startCustomCrop = (bounds: CropperDimension, box: CropperDimension, pixelSize: Size): CustomCrop => ({
  accepted: false,
  bounds,
  box,
  center: midpoint(box),
  invalid: false,
  pixelSize,
  ratio: null,
  requested: { height: box.height, width: box.width },
  rounded: false,
});

export const cropLimits = ({ bounds, center }: CustomCrop): Size => ({
  height: 2 * Math.min(center.y - bounds.y, bounds.y + bounds.height - center.y),
  width: 2 * Math.min(center.x - bounds.x, bounds.x + bounds.width - center.x),
});

const epsilon = 1e-8;

export const validLength = (value: number, maximum: number) => value >= 1 - epsilon && value <= maximum + epsilon;

// A common ratio like 3:2 can land on exact pixel multiples. For arbitrary ratios the
// nearest integer dimensions require the user's explicit approval before either action.
export const simpleRatio = (ratio: number): null | Size => {
  for (let height = 1; height <= 100; height++) {
    const width = Math.round(ratio * height);

    if (width > 0 && Math.abs(width / height - ratio) < epsilon) return { height, width };
  }

  return null;
};

const atCenter = ({ height, width }: Size, { x, y }: Point) => ({
  height,
  width,
  x: Math.round(x - width / 2),
  y: Math.round(y - height / 2),
});

const fit = (crop: CustomCrop): CustomCrop => {
  const { center, ratio, requested } = crop;
  const max = cropLimits(crop);

  if (!validLength(requested.width, max.width) || !validLength(requested.height, max.height)) {
    return { ...crop, accepted: false, invalid: true };
  }

  let width = Math.round(requested.width + epsilon);
  let height = Math.round(requested.height + epsilon);
  const step = ratio && simpleRatio(ratio);

  if (step) {
    const multiple = Math.min(
      Math.round(requested.width / step.width + epsilon),
      Math.floor(max.width / step.width),
      Math.floor(max.height / step.height),
    );
    const w = multiple * step.width;
    const h = multiple * step.height;

    // A 4:3 step can be up to two pixels away. Don't snap to a distant multiple
    // for a less common ratio or change the user's center to make it fit.
    if (multiple && Math.abs(w - requested.width) <= 2 && Math.abs(h - requested.height) <= 2) {
      width = w;
      height = h;
    }
  }

  const box = atCenter({ height, width }, center);
  const rounded = Math.abs(width - requested.width) > epsilon || Math.abs(height - requested.height) > epsilon;

  return { ...crop, accepted: false, box, invalid: false, rounded };
};

export const setCropLocked = (crop: CustomCrop, locked: boolean): CustomCrop =>
  fit({ ...crop, ratio: locked ? crop.requested.width / crop.requested.height : null });

export const resizeCrop = (crop: CustomCrop, axis: Axis, value: number): CustomCrop => {
  const { ratio } = crop;
  const requested = { ...crop.requested, [axis]: value };

  if (ratio && Number.isFinite(value)) {
    if (axis === 'width') requested.height = value / ratio;
    else requested.width = value * ratio;
  }

  return fit({ ...crop, requested });
};

export const centerCrop = (crop: CustomCrop): CustomCrop => {
  const center = midpoint(crop.bounds);

  return crop.invalid ? fit({ ...crop, center }) : { ...crop, box: atCenter(crop.box, center), center };
};

export const moveCrop = (crop: CustomCrop, dx: number, dy: number): CustomCrop => {
  const { bounds, box, center } = crop;

  if (crop.invalid) return crop;

  const clamp = (value: number, offset: number, span: number, size: number) =>
    Math.max(offset + size / 2, Math.min(value, offset + span - size / 2));
  const x = clamp(center.x + Math.round(dx), bounds.x, bounds.width, box.width);
  const y = clamp(center.y + Math.round(dy), bounds.y, bounds.height, box.height);

  // Moving a previously approved selection must never quantize its size again.
  return { ...crop, box: atCenter(box, { x, y }), center: { x, y } };
};
