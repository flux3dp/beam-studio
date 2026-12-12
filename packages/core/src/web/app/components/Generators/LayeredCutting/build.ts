import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import type { RecipeBuild, RecipePart } from '../../dialogs/RecipeGenerator/types';

import { cleanup } from './cleanup';
import { connect, trace } from './contours';
import type { Raster } from './contours';
import { cutPlanes } from './tones';

export const palettes = [
  ['#fff0c8', '#ffb85d', '#8cd1bf', '#48a5a0', '#216875', '#10394a'],
  ['#fae6b7', '#f3b669', '#d97b50', '#aa5543', '#644159', '#322d48'],
  ['#e6f3e9', '#9ed9c3', '#60b3ad', '#34818e', '#21576c', '#132f45'],
  ['#f2e3c3', '#d9b981', '#c89964', '#a67545', '#7f5031', '#492d27'],
];

export const defaults = {
  bridge: 2,
  detail: 1.6,
  discard: false,
  invert: false,
  layers: 5,
  palette: 0,
  pin: 3,
  rim: 8,
  shift: 0,
  smoothing: 1,
  stock: 3,
  width: 148,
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
  const { bridge, discard, invert, layers, palette, pin, rim, shift, smoothing, stock, width } = settings;
  const { height: h, pixels, width: w } = raster;
  const scale = (width - 2 * rim) / w;
  const height = scale * h + 2 * rim;
  const unit = SCENE_PER_MM;

  if (
    !Number.isInteger(smoothing) ||
    smoothing < 0 ||
    smoothing > 2 ||
    !Number.isInteger(layers) ||
    layers < 2 ||
    layers > 6 ||
    !palettes[palette] ||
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

  if (rim - pin < 3 || Math.min(w, h) * scale < Math.max(12, discard ? 0 : bridge * 3)) return 'frame';

  const cut: string[] = [];
  const pages: number[][] = [];
  const edge = (rim * unit) / 2;
  const registration = pin
    ? [hole(edge, edge, pin * unit), hole(width * unit - edge, height * unit - edge, pin * unit)]
    : [];
  const outline = `M0 0H${width * unit}V${height * unit}H0Z`;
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
    const mask = { height: h, pixels: plane.pixels, width: w };

    if (raster.adaptive) cleanup(mask, scale, settings.detail);

    const tabs = connect(mask, discard ? 0 : Math.ceil(bridge / scale), minimum);

    if (!mask.pixels.includes(1) || !mask.pixels.includes(0)) continue;

    if (previous && mask.pixels.every((p, i) => previous![i] === p)) continue;

    if (!discard && tabs > 80) return 'complex';

    const loops = trace(mask, scale * unit, rim * unit, plane.field);

    if (!loops) return 'complex';

    nodes += loops.reduce((total, d) => total + d.split(/[QL]/).length, 0);

    if (nodes > 18000) return 'complex';

    add(loops);
    previous = mask.pixels;
    bridges += tabs;
  }

  if (pages.length < 2) return 'flat';

  const colors = palettes[palette];
  const parts = pages.map<RecipePart>((cuts, i) => ({
    color: colors[Math.round((i * (colors.length - 1)) / (pages.length - 1))],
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
