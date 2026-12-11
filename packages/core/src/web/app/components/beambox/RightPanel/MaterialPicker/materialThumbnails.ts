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
 * Swatch photos (160 × 160 JPEG, packages/core/src/web/assets/img/materials), taken from FLUX Go's
 * BeamGo material swatches. Only materials the photo shows exactly or closely have one; a weak
 * match (black ABS, iron, galvanised steel) or none at all gets the family tile instead, so a
 * photo never suggests a substrate the preset was not made for. The photos' original source is
 * undocumented in FLUX Go: docs/prd/material-picker.md, open decision 5.
 */
export const materialPhotos: Readonly<Partial<Record<MaterialKey, string>>> = {
  bamboo: 'bamboo.jpg',
  black_acrylic: 'black-acrylic.jpg',
  cardboard: 'kraft-card.jpg',
  cardstock: 'photo-paper.jpg',
  cork: 'cork.jpg',
  mdf: 'mdf.jpg',
  metal: 'stainless-steel.jpg',
  opaque_acrylic: 'black-acrylic.jpg',
  stainless_steel: 'stainless-steel.jpg',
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
