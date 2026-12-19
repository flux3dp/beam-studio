import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import type { RecipeBuild, RecipePart } from '../../dialogs/RecipeGenerator/types';

import { cleanup } from './cleanup';
import { original, sheetColors } from './colors';
import { connect, trace } from './contours';
import type { Raster } from './contours';
import { frameLayout, framePath, silhouetteFrame } from './frames';
import type { Frame } from './frames';
import { isValidOutline, type Outline } from './outline';
import { cutPlanes } from './tones';

export const defaults = {
  bridge: 2,
  detail: 1.6,
  discard: false,
  frame: 'rectangle' as Frame,
  invert: false,
  layers: 5,
  outline: null as null | Outline,
  panX: 0,
  panY: 0,
  pin: 3,
  radius: 12,
  rim: 8,
  shift: 0,
  smoothing: 1,
  stock: 3,
  width: 148,
  zoom: 100,
};
export type Settings = typeof defaults;

export interface Stack extends RecipeBuild {
  bridges: number;
  pages: number[][];
  parts: RecipePart[];
  removed: number;
}

const hole = (x: number, y: number, d: number) => {
  const r = d / 2;

  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${d} 0a${r} ${r} 0 1 0 -${d} 0Z`;
};

export function buildStack(
  raster: Raster,
  settings: Settings,
  name: string,
): 'complex' | 'flat' | 'frame' | 'size' | Stack {
  const { bridge, discard, frame, invert, layers, rim, shift, smoothing, stock, width } = settings;
  const { height: h, pixels, width: w } = raster;
  const silhouette = silhouetteFrame(frame);
  const pin = silhouette ? 0 : settings.pin;
  const unit = SCENE_PER_MM;

  if (
    (silhouette &&
      !(
        Math.abs(settings.panX) <= 20 &&
        Math.abs(settings.panY) <= 20 &&
        settings.zoom >= 70 &&
        settings.zoom <= 140
      )) ||
    (frame === 'rounded' && !(settings.radius >= 0 && settings.radius <= 300)) ||
    !Number.isInteger(smoothing) ||
    smoothing < 0 ||
    smoothing > 2 ||
    !Number.isInteger(layers) ||
    layers < 2 ||
    layers > 6 ||
    !(w >= 2 && h >= 2 && w <= 256 && h <= 256 && pixels.length === w * h) ||
    !(
      width >= 40 &&
      width <= 600 &&
      stock >= 0.5 &&
      stock <= 12 &&
      settings.detail >= 0 &&
      settings.detail <= 4 &&
      Math.abs(shift) <= 40 &&
      (discard || (bridge >= 1 && bridge <= 6)) &&
      rim >= 3 &&
      rim <= 40 &&
      pin >= 0 &&
      pin <= 8
    )
  ) {
    return 'size';
  }

  if (rim - pin < 3 - 1e-9 || width <= 2 * rim || (frame === 'custom' && !isValidOutline(settings.outline))) {
    return 'frame';
  }

  const { edge, heightMm: height, offset, opening, place, scale } = frameLayout(raster, settings);

  if (Math.min(width, height) - 2 * rim < Math.max(12, discard ? 0 : bridge * 3)) return 'frame';

  if (opening && !opening.includes(255)) return 'frame';

  const cut: string[] = [];
  const pages: number[][] = [];
  const registration = pin
    ? [hole(edge * unit, edge * unit, pin * unit), hole((width - edge) * unit, (height - edge) * unit, pin * unit)]
    : [];
  const outline = framePath(frame, width * unit, height * unit, settings.radius * unit, settings.outline);
  const add = (loops: string[]) => {
    const paths = [...loops, ...registration, outline];

    pages.push(paths.map((_, index) => cut.length + index));
    cut.push(...paths);
  };

  add([]);

  let bridges = 0;
  let previous: Uint8Array | undefined;
  let nodes = 0;

  const radius = Math.min(Math.floor(Math.min(w, h) / 16), [0, 2, 4][smoothing]);
  const smallArea = raster.adaptive ? 4 * settings.detail ** 2 : 0;
  const minimum = Math.max(4, Math.ceil(Math.max(smallArea, [0.5, 6, 16][smoothing]) / (scale * scale)));

  for (const plane of cutPlanes(raster, layers, invert, shift, radius, settings.detail > 0)) {
    const mask = place(plane);

    if (raster.adaptive) cleanup(mask, scale, settings.detail);

    // Filling tiny isolated openings (e.g. near a wingtip) must not turn
    // an empty or discarded plane into a new frame-only sheet.
    const artwork = opening && mask.pixels.slice();

    // Count everything outside the opening as solid before identifying
    // islands. A bridge can now land anywhere along the actual silhouette.
    if (opening) {
      for (let i = 0; i < opening.length; i++) {
        if (opening[i] < 128) mask.pixels[i] = 1;

        if (mask.field) mask.field[i] = Math.min(mask.field[i], opening[i]);
      }
    }

    const tabs = connect(mask, discard ? 0 : Math.ceil(bridge / scale), minimum, raster.ground, previous);

    if (!mask.pixels.includes(0) || !mask.pixels.includes(1)) continue;

    if (opening && artwork && !artwork.some((v, i) => v && opening[i] >= 128 && mask.pixels[i])) continue;

    if (previous && mask.pixels.every((p, i) => previous![i] === p)) continue;

    if (!discard && tabs > 80) return 'complex';

    const loops = trace(mask, scale * unit, offset * unit, mask.field);

    if (!loops) return 'complex';

    nodes += loops.reduce((total, d) => total + d.split(/[QL]/).length, 0);

    if (nodes > 18000) return 'complex';

    add(loops);
    previous = mask.pixels;
    bridges += tabs;
  }

  if (pages.length < 2) return 'flat';

  const colors = sheetColors(original, pages.length);
  const parts = pages.map<RecipePart>((cuts, i) => ({
    color: colors[i],
    cuts,
    name: `${name} ${i + 1}/${pages.length}`,
    position: [0, 0, (i + 0.5) * stock],
    rotation: [0, 0, 0, 1],
    thickness: stock,
  }));

  return {
    bridges: discard ? 0 : bridges,
    cut,
    engrave: [],
    font: null,
    heightMm: height,
    pages,
    parts,
    removed: discard ? bridges : 0,
    widthMm: width,
  };
}
