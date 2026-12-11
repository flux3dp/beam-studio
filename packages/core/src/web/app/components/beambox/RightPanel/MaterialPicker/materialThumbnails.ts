import type { PresetName } from '@core/app/constants/presetNames';

export type MaterialKey = PresetName['material'];

/**
 * The material families the fallback tiles are tinted by (MaterialThumbnail.module.scss). Brass,
 * gold and copper get warm tints of their own; the rest of the metals share the cool one.
 */
export type MaterialFamily =
  | 'acrylic'
  | 'copper'
  | 'glass'
  | 'gold'
  | 'leather'
  | 'metal'
  | 'paper'
  | 'plastic'
  | 'stone'
  | 'textile'
  | 'wood';

/** Every material of presetNames.ts: a new material fails type checking until it has a family. */
export const materialFamilies: Readonly<Record<MaterialKey, MaterialFamily>> = {
  acrylic: 'acrylic',
  acrylic_film: 'acrylic',
  aluminum: 'metal',
  bamboo: 'wood',
  black_abs: 'plastic',
  black_acrylic: 'acrylic',
  brass: 'gold',
  canvas: 'textile',
  canvas_fabric: 'textile',
  cardboard: 'paper',
  cardstock: 'paper',
  copper: 'copper',
  cork: 'wood',
  dark_brown_leather: 'leather',
  denim: 'textile',
  fabric: 'textile',
  flat_stone: 'stone',
  galvanized_steel: 'metal',
  glass: 'glass',
  gloss_leather: 'leather',
  gold: 'gold',
  iron: 'metal',
  k9_crystal: 'glass',
  leather: 'leather',
  light_brown_leather: 'leather',
  mdf: 'wood',
  metal: 'metal',
  natural_leather: 'leather',
  nonwoven_fabric: 'textile',
  nylon: 'plastic',
  opaque_acrylic: 'acrylic',
  pc: 'plastic',
  pla: 'plastic',
  pu_leather: 'leather',
  pvc: 'plastic',
  rubber: 'plastic',
  silicone: 'plastic',
  silver: 'metal',
  slate: 'stone',
  stainless_steel: 'metal',
  stainless_steel_304: 'metal',
  stainless_steel_430: 'metal',
  stainless_steel_spray: 'metal',
  sticker: 'paper',
  stone: 'stone',
  titanium: 'metal',
  white_abs: 'plastic',
  wood: 'wood',
  wood_plywood: 'wood',
  wood_solid: 'wood',
};

/** Where the swatch photos are served from: assets/img is copied to core-img by both apps' webpack. */
export const MATERIAL_PHOTO_DIR = 'core-img/materials';

/**
 * Swatch photos (160 × 160 JPEG, packages/core/src/web/assets/img/materials), one for every material. Ten come
 * from FLUX Go's BeamGo material swatches (bamboo, basswood-plywood, black-acrylic, cork, kraft-card, mdf,
 * photo-paper, pine, stainless-steel, wood-board; their original source is undocumented in FLUX Go:
 * docs/prd/material-picker.md, open decision 5). The other 34 were generated on 2026-12-11 with Codex image
 * generation from one shared prompt that restages those ten (a corner of one sheet on a white table, the near
 * edge across the bottom, soft light from the upper left), each prompt naming the exact substrate, so the set
 * reads as one shoot. Materials that differ only in grade or finish share a photo (304, 430 and sprayed stainless steel,
 * canvas fabric). A photo that fails to load falls back to the family tile.
 */
export const materialPhotos: Readonly<Partial<Record<MaterialKey, string>>> = {
  acrylic: 'acrylic.jpg',
  acrylic_film: 'acrylic-film.jpg',
  aluminum: 'aluminum.jpg',
  bamboo: 'bamboo.jpg',
  black_abs: 'black-abs.jpg',
  black_acrylic: 'black-acrylic.jpg',
  brass: 'brass.jpg',
  canvas: 'canvas.jpg',
  canvas_fabric: 'canvas.jpg',
  cardboard: 'kraft-card.jpg',
  cardstock: 'photo-paper.jpg',
  copper: 'copper.jpg',
  cork: 'cork.jpg',
  dark_brown_leather: 'dark-brown-leather.jpg',
  denim: 'denim.jpg',
  fabric: 'fabric.jpg',
  flat_stone: 'flat-stone.jpg',
  galvanized_steel: 'galvanized-steel.jpg',
  glass: 'glass.jpg',
  gloss_leather: 'gloss-leather.jpg',
  gold: 'gold.jpg',
  iron: 'iron.jpg',
  k9_crystal: 'k9-crystal.jpg',
  leather: 'leather.jpg',
  light_brown_leather: 'light-brown-leather.jpg',
  mdf: 'mdf.jpg',
  metal: 'stainless-steel.jpg',
  natural_leather: 'natural-leather.jpg',
  nonwoven_fabric: 'nonwoven-fabric.jpg',
  nylon: 'nylon.jpg',
  opaque_acrylic: 'black-acrylic.jpg',
  pc: 'pc.jpg',
  pla: 'pla.jpg',
  pu_leather: 'pu-leather.jpg',
  pvc: 'pvc.jpg',
  rubber: 'rubber.jpg',
  silicone: 'silicone.jpg',
  silver: 'silver.jpg',
  slate: 'slate.jpg',
  stainless_steel: 'stainless-steel.jpg',
  stainless_steel_304: 'stainless-steel.jpg',
  stainless_steel_430: 'stainless-steel.jpg',
  stainless_steel_spray: 'stainless-steel.jpg',
  sticker: 'sticker.jpg',
  stone: 'stone.jpg',
  titanium: 'titanium.jpg',
  white_abs: 'white-abs.jpg',
  wood: 'wood-board.jpg',
  wood_plywood: 'basswood-plywood.jpg',
  wood_solid: 'pine.jpg',
};

export const getMaterialPhotoSrc = (material: string | undefined): null | string => {
  const file = material ? materialPhotos[material as MaterialKey] : undefined;

  return file ? `${MATERIAL_PHOTO_DIR}/${file}` : null;
};

export const getMaterialFamily = (material: string | undefined): MaterialFamily | null =>
  (material && materialFamilies[material as MaterialKey]) || null;
