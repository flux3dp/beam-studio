import { beamGoPresetNames } from '@core/app/constants/beamgo-presets';
import type { LocalizedString, Material, MaterialCategory, MaterialRegion } from '@core/interfaces/IMaterial';

/**
 * Curation layer that groups the flat preset keys into Materials (PRD §9), following PM's
 * material package (materials.csv + presets.csv; see the material-browser skill for the
 * update workflow). Parameter values are NOT duplicated here — getBundledCatalog() pulls
 * them from the preset tables at build time, so the two can never drift.
 */

export interface BundledVariantDef {
  id: string;
  /**
   * The marketed inch label, NOT a mm conversion: a fraction [numerator, denominator]
   * (3mm → [1, 8] = ⅛″; 7mm → [9, 32]) or, where the product is sold by decimal inches,
   * a plain number (0.02 → 0.02″).
   * A generated variant carries ONE authoritative unit — the builder emits either this
   * or thicknessMm, picked by the user's default-units.
   */
  thicknessInch?: [number, number] | number;
  thicknessMm?: number;
}

export interface BundledMaterialDef {
  category: MaterialCategory;
  /** PM's processing note, shown under the material name */
  description?: string;
  id: string;
  /** Cover photo basename under assets/img/material-catalog/ (no extension); absent = coverColor/category fallback */
  image?: string;
  /** Literal name, for materials PM names in English only (US shop products) */
  name?: LocalizedString;
  /**
   * i18n key: beambox.material_browser.catalog.materials.*, else the legacy dropdown's
   * laser_panel.dropdown.materials.* (most ids are that block's keys)
   */
  nameKey?: string;
  /** Regions where this material is visible; absent = global (visible everywhere) */
  regions?: MaterialRegion[];
  /** Per-region FLUX Shop links (shown in the detail view when the viewer's region has one) */
  shopLinks?: Material['shopLinks'];
  tags?: string[];
  /** Thickness variants (one level only) — ALL thickness lives here, single-thickness materials get one variant */
  variants?: BundledVariantDef[];
}

export interface PresetMapping {
  /** Target material id from materialDefs */
  materialId: string;
  /** The operation: i18n key under laser_panel.dropdown.presets.* */
  nameKey: string;
  /**
   * Another key whose parameters this preset reuses as they are (US shop products that
   * PM lists with an existing material's values): the builder reads that key's scopes,
   * so the copy can never drift from its source.
   */
  sourceKey?: string;
  /** Scopes the preset to one variant; absent = applies to the whole material */
  variantId?: string;
}

// TODO: confirm the TW shop links below against https://tw-shop.flux3dp.com/collections/materials
// (open: teak/poplar plywood unmapped, leather kits unmapped, mixed acrylic points at a search page)
const TW_SHOP = 'https://tw-shop.flux3dp.com';

/* eslint-disable perfectionist/sort-objects */
export const materialDefs: BundledMaterialDef[] = [
  // Also holds PM's wood_plywood (beamo II only): the two key families cover disjoint
  // machines, so they are one material, shown as Plywood
  {
    id: 'wood',
    nameKey: 'wood_plywood',
    image: 'wood_plywood',
    category: 'wood',
    tags: ['wood'],
    shopLinks: { tw: `${TW_SHOP}/products/%E7%B4%A0%E9%9D%A2%E5%90%88%E6%9D%BF%E7%B3%BB%E5%88%97` },
    variants: [
      { id: 'wood-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'wood-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
      { id: 'wood-7mm', thicknessMm: 7, thicknessInch: [9, 32] },
      { id: 'wood-8mm', thicknessMm: 8, thicknessInch: [5, 16] },
      { id: 'wood-10mm', thicknessMm: 10, thicknessInch: [3, 8] },
    ],
  },
  {
    id: 'wood_solid',
    nameKey: 'wood_solid',
    image: 'wood_solid',
    category: 'wood',
    tags: ['solid wood'],
    variants: [
      { id: 'wood_solid-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'wood_solid-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'mdf',
    nameKey: 'mdf',
    image: 'mdf',
    category: 'wood',
    tags: ['mdf'],
    shopLinks: { tw: `${TW_SHOP}/products/mdf` },
    variants: [
      { id: 'mdf-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'mdf-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
      { id: 'mdf-7mm', thicknessMm: 7, thicknessInch: [9, 32] },
      { id: 'mdf-9mm', thicknessMm: 9, thicknessInch: 0.354 },
    ],
  },
  {
    id: 'bamboo',
    nameKey: 'bamboo',
    image: 'bamboo',
    category: 'wood',
    tags: ['bamboo'],
    variants: [
      { id: 'bamboo-2mm', thicknessMm: 2, thicknessInch: [1, 16] },
      { id: 'bamboo-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'hinoki',
    nameKey: 'hinoki',
    image: 'wood_solid',
    category: 'wood',
    tags: ['solid wood'],
    variants: [
      { id: 'hinoki-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
      { id: 'hinoki-10mm', thicknessMm: 10, thicknessInch: [3, 8] },
    ],
  },
  // BeamGo only (beamGoMaterialIds below): named as its preset table names them
  {
    id: 'beech',
    name: { default: 'Beech board', 'zh-tw': '櫸木板' },
    image: 'wood_solid',
    category: 'wood',
    tags: ['solid wood'],
  },
  {
    id: 'pine',
    name: { default: 'Pine', 'zh-tw': '松木' },
    image: 'wood_solid',
    category: 'wood',
    tags: ['solid wood'],
  },
  {
    id: 'black_walnut',
    name: { default: 'Black walnut', 'zh-tw': '黑胡桃木' },
    image: 'wood_solid',
    category: 'wood',
    tags: ['solid wood'],
  },
  {
    id: 'us_rowmark_colorshop_wood',
    name: { default: 'Rowmark ColorShop Wood', 'zh-tw': 'Rowmark ColorShop 木板' },
    image: 'us_colorshop_wood',
    category: 'wood',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_rowmark_colorshop_wood-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] }],
  },
  {
    id: 'us_rowmark_baltic_birch',
    name: { default: 'Rowmark Baltic Birch', 'zh-tw': 'Rowmark 波羅的海樺木合板' },
    image: 'wood_plywood',
    category: 'wood',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_rowmark_baltic_birch-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'us_rowmark_baltic_birch-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
      { id: 'us_rowmark_baltic_birch-7mm', thicknessMm: 7, thicknessInch: [9, 32] },
      { id: 'us_rowmark_baltic_birch-8mm', thicknessMm: 8, thicknessInch: [5, 16] },
      { id: 'us_rowmark_baltic_birch-10mm', thicknessMm: 10, thicknessInch: [3, 8] },
    ],
  },
  {
    id: 'us_bamboo_products',
    name: { default: 'Bamboo Products', 'zh-tw': '竹製品' },
    image: 'bamboo',
    category: 'wood',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_bamboo_products-2mm', thicknessMm: 2, thicknessInch: [1, 16] },
      { id: 'us_bamboo_products-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'us_laser_solid_wood_solid_wood_sheets',
    name: { default: 'Laser Solid Wood (Solid Wood Sheets)', 'zh-tw': '雷射用實木板' },
    image: 'wood_solid',
    category: 'wood',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_laser_solid_wood_solid_wood_sheets-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'us_laser_solid_wood_solid_wood_sheets-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'us_cork_products',
    name: { default: 'Cork Products', 'zh-tw': '軟木製品' },
    image: 'cork',
    category: 'wood',
    regions: ['us'],
    tags: ['FLUX Shop US'],
  },
  {
    id: 'us_chromaluxe_wood_sheet',
    name: { default: 'Chromaluxe Wood Sheet', 'zh-tw': 'Chromaluxe 木質板' },
    image: 'us_chromaluxe_wood',
    category: 'wood',
    regions: ['us'],
    tags: ['FLUX Shop US'],
  },
  {
    id: 'acrylic',
    nameKey: 'acrylic',
    image: 'acrylic_transparent',
    category: 'acrylic',
    tags: ['acrylic'],
    shopLinks: { tw: `${TW_SHOP}/products/3mm-%E5%A3%93%E5%85%8B%E5%8A%9B-40x30-%E5%85%AC%E5%88%86` },
    variants: [
      { id: 'acrylic-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'acrylic-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
      { id: 'acrylic-7mm', thicknessMm: 7, thicknessInch: [9, 32] },
      { id: 'acrylic-8mm', thicknessMm: 8, thicknessInch: [5, 16] },
      { id: 'acrylic-10mm', thicknessMm: 10, thicknessInch: [3, 8] },
    ],
  },
  {
    id: 'acrylic_film',
    nameKey: 'acrylic_film',
    image: 'acrylic_film',
    category: 'acrylic',
    tags: ['acrylic'],
    variants: [
      { id: 'acrylic_film-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'acrylic_film-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'black_acrylic',
    nameKey: 'black_acrylic',
    image: 'acrylic_opaque',
    category: 'acrylic',
    tags: ['acrylic'],
    shopLinks: { tw: `${TW_SHOP}/products/3mm-%E5%A3%93%E5%85%8B%E5%8A%9B-40x30-%E5%85%AC%E5%88%86` },
    variants: [
      { id: 'black_acrylic-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'black_acrylic-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'opaque_acrylic',
    nameKey: 'opaque_acrylic',
    image: 'acrylic_opaque',
    category: 'acrylic',
    tags: ['acrylic'],
    shopLinks: { tw: `${TW_SHOP}/products/3mm-%E5%A3%93%E5%85%8B%E5%8A%9B-40x30-%E5%85%AC%E5%88%86` },
  },
  {
    id: 'us_rowmark_colorhues_cast_acrylic',
    name: { default: 'Rowmark ColorHues Cast Acrylic', 'zh-tw': 'Rowmark ColorHues 鑄造壓克力' },
    image: 'acrylic_mixed',
    category: 'acrylic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_rowmark_colorhues_cast_acrylic-2.03mm', thicknessMm: 2.03, thicknessInch: 0.08 },
      { id: 'us_rowmark_colorhues_cast_acrylic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] },
      { id: 'us_rowmark_colorhues_cast_acrylic-6.35mm', thicknessMm: 6.35, thicknessInch: [1, 4] },
    ],
  },
  {
    id: 'us_rowmark_colorhues_glitter_cast_acrylic',
    name: { default: 'Rowmark ColorHues Glitter Cast Acrylic', 'zh-tw': 'Rowmark ColorHues 亮粉鑄造壓克力' },
    image: 'acrylic_glitter',
    category: 'acrylic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_rowmark_colorhues_glitter_cast_acrylic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] }],
  },
  {
    id: 'us_translucent_cast_acrylic',
    name: { default: 'Translucent Cast Acrylic', 'zh-tw': '半透明鑄造壓克力' },
    image: 'acrylic_transparent',
    category: 'acrylic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_translucent_cast_acrylic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] },
      { id: 'us_translucent_cast_acrylic-6.35mm', thicknessMm: 6.35, thicknessInch: [1, 4] },
    ],
  },
  {
    id: 'us_solid_cast_acrylic',
    name: { default: 'Solid Cast Acrylic', 'zh-tw': '實色鑄造壓克力' },
    image: 'acrylic_opaque',
    category: 'acrylic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_solid_cast_acrylic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] },
      { id: 'us_solid_cast_acrylic-6.35mm', thicknessMm: 6.35, thicknessInch: [1, 4] },
    ],
  },
  {
    id: 'us_fluorescent_cast_acrylic',
    name: { default: 'Fluorescent Cast Acrylic', 'zh-tw': '螢光鑄造壓克力' },
    image: 'acrylic_fluorescent',
    category: 'acrylic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_fluorescent_cast_acrylic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] }],
  },
  {
    id: 'us_sublimation_cast_acrylic',
    name: { default: 'Sublimation Cast Acrylic', 'zh-tw': '熱昇華鑄造壓克力' },
    image: 'us_sublimation_cast_acrylic',
    category: 'acrylic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_sublimation_cast_acrylic-3.99mm', thicknessMm: 3.99, thicknessInch: 0.157 }],
  },
  {
    id: 'leather',
    nameKey: 'leather',
    image: 'leather_genuine',
    category: 'leather',
    tags: ['leather'],
    variants: [
      { id: 'leather-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'leather-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  { id: 'pu_leather', nameKey: 'pu_leather', image: 'leather_faux', category: 'leather', tags: ['leather'] },
  {
    id: 'natural_leather',
    nameKey: 'natural_leather',
    image: 'leather_genuine',
    category: 'leather',
    tags: ['leather'],
  },
  {
    id: 'dark_brown_leather',
    nameKey: 'dark_brown_leather',
    image: 'leather_genuine',
    category: 'leather',
    tags: ['leather'],
  },
  {
    id: 'light_brown_leather',
    nameKey: 'light_brown_leather',
    image: 'leather_genuine',
    category: 'leather',
    tags: ['leather'],
    variants: [{ id: 'light_brown_leather-1mm', thicknessMm: 1, thicknessInch: [1, 32] }],
  },
  { id: 'gloss_leather', nameKey: 'gloss_leather', image: 'leather_genuine', category: 'leather', tags: ['leather'] },
  {
    id: 'us_saddle_collection_leather_like_sheet',
    name: { default: 'Saddle Collection Leather-Like Sheet', 'zh-tw': 'Saddle Collection 仿皮革片' },
    image: 'leather_faux',
    category: 'leather',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    description: 'Turn air assist off.',
    variants: [{ id: 'us_saddle_collection_leather_like_sheet-1.17mm', thicknessMm: 1.17, thicknessInch: 0.046 }],
  },
  { id: 'metal', nameKey: 'metal', image: 'metal_general', category: 'metal', tags: ['metal'] },
  { id: 'gold', nameKey: 'gold', image: 'metal_gold', category: 'metal', tags: ['metal'] },
  { id: 'brass', nameKey: 'brass', image: 'metal_brass', category: 'metal', tags: ['metal'] },
  { id: 'titanium', nameKey: 'titanium', image: 'metal_titanium', category: 'metal', tags: ['metal'] },
  {
    id: 'stainless_steel',
    nameKey: 'stainless_steel',
    image: 'metal_stainless',
    category: 'metal',
    tags: ['stainless steel'],
  },
  { id: 'aluminum', nameKey: 'aluminum', image: 'metal_aluminum', category: 'metal', tags: ['metal'] },
  { id: 'silver', nameKey: 'silver', image: 'metal_silver', category: 'metal', tags: ['metal'] },
  { id: 'iron', nameKey: 'iron', image: 'metal_iron', category: 'metal', tags: ['metal'] },
  { id: 'copper', nameKey: 'copper', image: 'metal_copper', category: 'metal', tags: ['metal'] },
  {
    id: 'stainless_steel_304',
    nameKey: 'stainless_steel_304',
    image: 'metal_stainless',
    category: 'metal',
    tags: ['stainless steel'],
  },
  {
    id: 'stainless_steel_430',
    nameKey: 'stainless_steel_430',
    image: 'metal_stainless',
    category: 'metal',
    tags: ['stainless steel'],
  },
  { id: 'galvanized_steel', nameKey: 'galvanized_steel', image: 'metal_steel', category: 'metal', tags: ['metal'] },
  // BeamGo only
  {
    id: 'black_metal_card',
    name: { default: 'Black metal card', 'zh-tw': '黑色金屬名片' },
    image: 'metal_general',
    category: 'metal',
    tags: ['metal'],
  },
  {
    id: 'us_cermark_lmm6000_stainless_steel',
    name: { default: 'Cermark LMM6000- Stainless Steel', 'zh-tw': 'Cermark LMM6000 不鏽鋼打標' },
    image: 'metal_stainless',
    category: 'metal',
    regions: ['us'],
    tags: ['FLUX Shop US'],
  },
  {
    id: 'us_cermark_ultra_stainless_steel',
    name: { default: 'Cermark Ultra- Stainless Steel', 'zh-tw': 'Cermark Ultra 不鏽鋼打標' },
    image: 'metal_stainless',
    category: 'metal',
    regions: ['us'],
    tags: ['FLUX Shop US'],
  },
  {
    id: 'us_alumamark_products',
    name: { default: 'Alumamark products', 'zh-tw': 'AlumaMark 鋁板' },
    image: 'us_alumamark',
    category: 'metal',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_alumamark_products-0.51mm', thicknessMm: 0.51, thicknessInch: 0.02 }],
  },
  { id: 'white_abs', nameKey: 'white_abs', image: 'plastic_abs', category: 'plastic', tags: ['plastic'] },
  { id: 'black_abs', nameKey: 'black_abs', image: 'plastic_abs', category: 'plastic', tags: ['plastic'] },
  { id: 'pla', nameKey: 'pla', image: 'plastic_pla', category: 'plastic', tags: ['plastic'] },
  { id: 'pvc', nameKey: 'pvc', image: 'plastic_pvc', category: 'plastic', tags: ['plastic'] },
  { id: 'nylon', nameKey: 'nylon', image: 'plastic_nylon', category: 'plastic', tags: ['plastic'] },
  { id: 'pc', nameKey: 'pc', image: 'plastic_pc', category: 'plastic', tags: ['plastic'] },
  {
    id: 'us_rowmark_lasermax_engraving_plastic',
    name: { default: 'Rowmark LaserMax Engraving Plastic', 'zh-tw': 'Rowmark LaserMax 雕刻塑膠板' },
    image: 'us_lasermax',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    description: 'Turn air assist off.',
    variants: [
      { id: 'us_rowmark_lasermax_engraving_plastic-1.59mm', thicknessMm: 1.59, thicknessInch: [1, 16] },
      { id: 'us_rowmark_lasermax_engraving_plastic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] },
    ],
  },
  {
    id: 'us_rowmark_ada_alternative_engraving_plastic',
    name: { default: 'Rowmark ADA Alternative Engraving Plastic', 'zh-tw': 'Rowmark ADA Alternative 雕刻塑膠板' },
    image: 'us_ada_alternative',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [
      { id: 'us_rowmark_ada_alternative_engraving_plastic-0.79mm', thicknessMm: 0.79, thicknessInch: [1, 32] },
      { id: 'us_rowmark_ada_alternative_engraving_plastic-1.59mm', thicknessMm: 1.59, thicknessInch: [1, 16] },
      { id: 'us_rowmark_ada_alternative_engraving_plastic-3.17mm', thicknessMm: 3.17, thicknessInch: [1, 8] },
    ],
  },
  {
    id: 'us_rowmark_flexibrass_020_engraving_plastic',
    name: { default: 'Rowmark Flexibrass .020 Engraving Plastic', 'zh-tw': 'Rowmark Flexibrass .020 雕刻塑膠板' },
    image: 'us_flexibrass',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    description: 'Turn air assist off.',
    variants: [{ id: 'us_rowmark_flexibrass_020_engraving_plastic-0.51mm', thicknessMm: 0.51, thicknessInch: 0.02 }],
  },
  {
    id: 'us_craft_plastic_sheet_plastic',
    name: { default: 'Craft Plastic Sheet Plastic', 'zh-tw': '手作塑膠板' },
    image: 'us_craft_plastic',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_craft_plastic_sheet_plastic-0.64mm', thicknessMm: 0.64, thicknessInch: 0.025 }],
  },
  {
    id: 'us_rowmark_durmark',
    name: { default: 'Rowmark DurMark', 'zh-tw': 'Rowmark DurMark 雕刻板' },
    image: 'us_durmark',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_rowmark_durmark-1.59mm', thicknessMm: 1.59, thicknessInch: [1, 16] }],
  },
  {
    id: 'us_ipi_laser_tuff',
    name: { default: 'IPI Laser Tuff', 'zh-tw': 'IPI Laser Tuff 雕刻板' },
    image: 'us_ipi_laser_tuff',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_ipi_laser_tuff-1.59mm', thicknessMm: 1.59, thicknessInch: [1, 16] }],
  },
  {
    id: 'us_rowmark_ultragrave',
    name: { default: 'Rowmark Ultragrave', 'zh-tw': 'Rowmark Ultragrave 雕刻板' },
    image: 'us_ultragrave',
    category: 'plastic',
    regions: ['us'],
    tags: ['FLUX Shop US'],
    variants: [{ id: 'us_rowmark_ultragrave-1.59mm', thicknessMm: 1.59, thicknessInch: [1, 16] }],
  },
  { id: 'sticker', nameKey: 'sticker', image: 'sticker', category: 'paper', tags: ['sticker'] },
  { id: 'cardstock', nameKey: 'cardstock', image: 'paper_cardstock', category: 'paper', tags: ['paper'] },
  {
    id: 'cardboard',
    nameKey: 'cardboard',
    image: 'paper_cardboard',
    category: 'paper',
    tags: ['paper'],
    variants: [
      { id: 'cardboard-2mm', thicknessMm: 2, thicknessInch: [1, 16] },
      { id: 'cardboard-7.5mm', thicknessMm: 7.5, thicknessInch: 0.295 },
    ],
  },
  {
    id: 'grey_cardboard',
    nameKey: 'grey_cardboard',
    image: 'paper_cardboard',
    category: 'paper',
    tags: ['paper'],
    variants: [{ id: 'grey_cardboard-1.5mm', thicknessMm: 1.5, thicknessInch: 0.059 }],
  },
  // BeamGo only
  {
    id: 'photo_paper',
    name: { default: 'Photo paper', 'zh-tw': '相紙' },
    image: 'paper_cardstock',
    category: 'paper',
    tags: ['paper'],
  },
  { id: 'glass', nameKey: 'glass', image: 'glass', category: 'other', tags: ['glass'] },
  { id: 'k9_crystal', nameKey: 'k9_crystal', image: 'glass_k9_crystal', category: 'other', tags: ['crystal'] },
  { id: 'slate', nameKey: 'slate', image: 'stone_slate', category: 'other', tags: ['stone'] },
  { id: 'stone', nameKey: 'stone', image: 'stone', category: 'other', tags: ['stone'] },
  { id: 'flat_stone', nameKey: 'flat_stone', image: 'stone', category: 'other', tags: ['stone'] },
  {
    id: 'us_slate_products',
    name: { default: 'Slate Products', 'zh-tw': '板岩製品' },
    image: 'stone_slate',
    category: 'other',
    regions: ['us'],
    tags: ['FLUX Shop US'],
  },
  {
    id: 'rubber',
    nameKey: 'rubber',
    image: 'rubber',
    category: 'other',
    tags: ['rubber'],
    shopLinks: { tw: `${TW_SHOP}/products/%E7%84%A1%E6%AF%92%E7%84%A1%E8%87%AD%E5%8D%B0%E7%AB%A0%E5%A2%8A` },
    variants: [{ id: 'rubber-2mm', thicknessMm: 2, thicknessInch: [1, 16] }],
  },
  { id: 'silicone', nameKey: 'silicone', image: 'silicone', category: 'other', tags: ['rubber'] },
  {
    id: 'denim',
    nameKey: 'denim',
    image: 'fabric_denim',
    category: 'other',
    tags: ['fabric'],
    variants: [{ id: 'denim-1mm', thicknessMm: 1, thicknessInch: [1, 32] }],
  },
  {
    id: 'fabric',
    nameKey: 'fabric',
    image: 'fabric',
    category: 'other',
    tags: ['fabric'],
    variants: [
      { id: 'fabric-3mm', thicknessMm: 3, thicknessInch: [1, 8] },
      { id: 'fabric-5mm', thicknessMm: 5, thicknessInch: [3, 16] },
    ],
  },
  {
    id: 'canvas',
    nameKey: 'canvas',
    image: 'fabric_canvas',
    category: 'other',
    tags: ['fabric'],
    variants: [{ id: 'canvas-1mm', thicknessMm: 1, thicknessInch: [1, 32] }],
  },
  {
    id: 'nonwoven_fabric',
    nameKey: 'nonwoven_fabric',
    image: 'fabric_felt',
    category: 'other',
    tags: ['fabric'],
    variants: [{ id: 'nonwoven_fabric-3mm', thicknessMm: 3, thicknessInch: [1, 8] }],
  },
  { id: 'canvas_fabric', nameKey: 'canvas_fabric', image: 'fabric_canvas', category: 'other', tags: ['fabric'] },
  { id: 'cork', nameKey: 'cork', image: 'cork', category: 'other', tags: ['cork'] },
  {
    id: 'us_rowmark_lasermag',
    name: { default: 'Rowmark LaserMag', 'zh-tw': 'Rowmark LaserMag 磁性雕刻板' },
    image: 'us_lasermag',
    category: 'other',
    regions: ['us'],
    tags: ['FLUX Shop US'],
  },
];

/**
 * Every bundled preset key mapped exactly once, plus the sourceKey copies (enforced by
 * unit test). Order within a material follows insertion order here.
 */
/**
 * BeamGo's presets come as their own table (beamgo-presets.json): per wattage, a line and a fill
 * preset for each material it names, and one 3 mm cut. The table has no material ids, so its
 * English names are matched to materials here; its engraving presets carry no thickness.
 */
const beamGoMaterialIds: Record<string, string> = {
  '300 g kraft card': 'cardstock',
  'Bamboo board': 'bamboo',
  'Basswood plywood': 'wood',
  'Beech board': 'beech',
  'Black metal card': 'black_metal_card',
  'Black opaque acrylic': 'black_acrylic',
  'Black walnut': 'black_walnut',
  'Cork coaster': 'cork',
  MDF: 'mdf',
  'Photo paper': 'photo_paper',
  Pine: 'pine',
  'SUS304 stainless steel': 'stainless_steel_304',
};

const beamGoMappings = Object.fromEntries(
  Object.entries(beamGoPresetNames).map(([key, { mode, nameEn }]): [string, PresetMapping] => [
    key,
    mode === 'cut'
      ? { materialId: 'wood', variantId: 'wood-3mm', nameKey: 'cutting' }
      : // 'line' / 'fill': named by BeamGo's own mode labels (lang.beamgo), see getPresetDisplayName
        { materialId: beamGoMaterialIds[nameEn], nameKey: mode },
  ]),
);

export const presetMappings: Record<string, PresetMapping> = {
  ...beamGoMappings,
  wood_3mm_cutting: { materialId: 'wood', variantId: 'wood-3mm', nameKey: 'cutting' },
  wood_5mm_cutting: { materialId: 'wood', variantId: 'wood-5mm', nameKey: 'cutting' },
  wood_7mm_cutting: { materialId: 'wood', variantId: 'wood-7mm', nameKey: 'cutting' },
  wood_8mm_cutting: { materialId: 'wood', variantId: 'wood-8mm', nameKey: 'cutting' },
  wood_10mm_cutting: { materialId: 'wood', variantId: 'wood-10mm', nameKey: 'cutting' },
  wood_engraving: { materialId: 'wood', nameKey: 'engraving' },
  wood_printing: { materialId: 'wood', nameKey: 'printing' },
  wood_plywood_3mm_cutting: { materialId: 'wood', variantId: 'wood-3mm', nameKey: 'cutting' },
  wood_plywood_5mm_cutting: { materialId: 'wood', variantId: 'wood-5mm', nameKey: 'cutting' },
  wood_plywood_engraving: { materialId: 'wood', nameKey: 'engraving' },
  wood_solid_3mm_cutting: { materialId: 'wood_solid', variantId: 'wood_solid-3mm', nameKey: 'cutting' },
  wood_solid_5mm_cutting: { materialId: 'wood_solid', variantId: 'wood_solid-5mm', nameKey: 'cutting' },
  wood_solid_engraving: { materialId: 'wood_solid', nameKey: 'engraving' },
  mdf_3mm_cutting: { materialId: 'mdf', variantId: 'mdf-3mm', nameKey: 'cutting' },
  mdf_5mm_cutting: { materialId: 'mdf', variantId: 'mdf-5mm', nameKey: 'cutting' },
  mdf_7mm_cutting: { materialId: 'mdf', variantId: 'mdf-7mm', nameKey: 'cutting' },
  mdf_engraving: { materialId: 'mdf', nameKey: 'engraving' },
  mdf_printing: { materialId: 'mdf', nameKey: 'printing' },
  mdf_9mm_cutting: { materialId: 'mdf', variantId: 'mdf-9mm', nameKey: 'cutting' },
  bamboo_2mm_cutting: { materialId: 'bamboo', variantId: 'bamboo-2mm', nameKey: 'cutting' },
  bamboo_5mm_cutting: { materialId: 'bamboo', variantId: 'bamboo-5mm', nameKey: 'cutting' },
  bamboo_printing: { materialId: 'bamboo', nameKey: 'printing' },
  hinoki_10mm_cutting: { materialId: 'hinoki', variantId: 'hinoki-10mm', nameKey: 'cutting' },
  hinoki_5mm_cutting: { materialId: 'hinoki', variantId: 'hinoki-5mm', nameKey: 'cutting' },
  jpp_rowmark_colorshop_wood_1_8in_engraving: {
    materialId: 'us_rowmark_colorshop_wood',
    variantId: 'us_rowmark_colorshop_wood-3.17mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_colorshop_wood_1_8in_cutting: {
    materialId: 'us_rowmark_colorshop_wood',
    variantId: 'us_rowmark_colorshop_wood-3.17mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_baltic_birch__wood_plywood_3mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-3mm',
    nameKey: 'cutting',
    sourceKey: 'wood_plywood_3mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_plywood_5mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-5mm',
    nameKey: 'cutting',
    sourceKey: 'wood_plywood_5mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_plywood_engraving: {
    materialId: 'us_rowmark_baltic_birch',
    nameKey: 'engraving',
    sourceKey: 'wood_plywood_engraving',
  },
  jpp_rowmark_baltic_birch__wood_3mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-3mm',
    nameKey: 'cutting',
    sourceKey: 'wood_3mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_5mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-5mm',
    nameKey: 'cutting',
    sourceKey: 'wood_5mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_7mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-7mm',
    nameKey: 'cutting',
    sourceKey: 'wood_7mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_8mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-8mm',
    nameKey: 'cutting',
    sourceKey: 'wood_8mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_10mm_cutting: {
    materialId: 'us_rowmark_baltic_birch',
    variantId: 'us_rowmark_baltic_birch-10mm',
    nameKey: 'cutting',
    sourceKey: 'wood_10mm_cutting',
  },
  jpp_rowmark_baltic_birch__wood_engraving: {
    materialId: 'us_rowmark_baltic_birch',
    nameKey: 'engraving',
    sourceKey: 'wood_engraving',
  },
  jpp_rowmark_baltic_birch__wood_printing: {
    materialId: 'us_rowmark_baltic_birch',
    nameKey: 'printing',
    sourceKey: 'wood_printing',
  },
  jpp_bamboo_products__bamboo_2mm_cutting: {
    materialId: 'us_bamboo_products',
    variantId: 'us_bamboo_products-2mm',
    nameKey: 'cutting',
    sourceKey: 'bamboo_2mm_cutting',
  },
  jpp_bamboo_products__bamboo_5mm_cutting: {
    materialId: 'us_bamboo_products',
    variantId: 'us_bamboo_products-5mm',
    nameKey: 'cutting',
    sourceKey: 'bamboo_5mm_cutting',
  },
  jpp_bamboo_products__bamboo_printing: {
    materialId: 'us_bamboo_products',
    nameKey: 'printing',
    sourceKey: 'bamboo_printing',
  },
  jpp_laser_solid_wood_solid_wood_sheets__wood_solid_3mm_cutting: {
    materialId: 'us_laser_solid_wood_solid_wood_sheets',
    variantId: 'us_laser_solid_wood_solid_wood_sheets-3mm',
    nameKey: 'cutting',
    sourceKey: 'wood_solid_3mm_cutting',
  },
  jpp_laser_solid_wood_solid_wood_sheets__wood_solid_5mm_cutting: {
    materialId: 'us_laser_solid_wood_solid_wood_sheets',
    variantId: 'us_laser_solid_wood_solid_wood_sheets-5mm',
    nameKey: 'cutting',
    sourceKey: 'wood_solid_5mm_cutting',
  },
  jpp_laser_solid_wood_solid_wood_sheets__wood_solid_engraving: {
    materialId: 'us_laser_solid_wood_solid_wood_sheets',
    nameKey: 'engraving',
    sourceKey: 'wood_solid_engraving',
  },
  jpp_cork_products__cork_printing: { materialId: 'us_cork_products', nameKey: 'printing', sourceKey: 'cork_printing' },
  jpp_chromaluxe_wood_sheet_nain_engraving: { materialId: 'us_chromaluxe_wood_sheet', nameKey: 'engraving' },
  acrylic_3mm_cutting: { materialId: 'acrylic', variantId: 'acrylic-3mm', nameKey: 'cutting' },
  acrylic_5mm_cutting: { materialId: 'acrylic', variantId: 'acrylic-5mm', nameKey: 'cutting' },
  acrylic_7mm_cutting: { materialId: 'acrylic', variantId: 'acrylic-7mm', nameKey: 'cutting' },
  acrylic_8mm_cutting: { materialId: 'acrylic', variantId: 'acrylic-8mm', nameKey: 'cutting' },
  acrylic_10mm_cutting: { materialId: 'acrylic', variantId: 'acrylic-10mm', nameKey: 'cutting' },
  acrylic_engraving: { materialId: 'acrylic', nameKey: 'engraving' },
  acrylic_printing: { materialId: 'acrylic', nameKey: 'printing' },
  acrylic_film_3mm_cutting: { materialId: 'acrylic_film', variantId: 'acrylic_film-3mm', nameKey: 'cutting' },
  acrylic_film_5mm_cutting: { materialId: 'acrylic_film', variantId: 'acrylic_film-5mm', nameKey: 'cutting' },
  acrylic_film_engraving: { materialId: 'acrylic_film', nameKey: 'engraving' },
  black_acrylic_3mm_cutting: { materialId: 'black_acrylic', variantId: 'black_acrylic-3mm', nameKey: 'cutting' },
  black_acrylic_5mm_cutting: { materialId: 'black_acrylic', variantId: 'black_acrylic-5mm', nameKey: 'cutting' },
  black_acrylic_engraving: { materialId: 'opaque_acrylic', nameKey: 'engraving' },
  opaque_acrylic: { materialId: 'opaque_acrylic', nameKey: 'marking' },
  jpp_rowmark_colorhues_cast_acrylic_0_080in_engraving: {
    materialId: 'us_rowmark_colorhues_cast_acrylic',
    variantId: 'us_rowmark_colorhues_cast_acrylic-2.03mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_colorhues_cast_acrylic_0_080in_cutting: {
    materialId: 'us_rowmark_colorhues_cast_acrylic',
    variantId: 'us_rowmark_colorhues_cast_acrylic-2.03mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_colorhues_cast_acrylic_1_8in_engraving: {
    materialId: 'us_rowmark_colorhues_cast_acrylic',
    variantId: 'us_rowmark_colorhues_cast_acrylic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_colorhues_cast_acrylic_1_8in_cutting: {
    materialId: 'us_rowmark_colorhues_cast_acrylic',
    variantId: 'us_rowmark_colorhues_cast_acrylic-3.17mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_colorhues_cast_acrylic_1_4in_engraving: {
    materialId: 'us_rowmark_colorhues_cast_acrylic',
    variantId: 'us_rowmark_colorhues_cast_acrylic-6.35mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_colorhues_cast_acrylic_1_4in_cutting: {
    materialId: 'us_rowmark_colorhues_cast_acrylic',
    variantId: 'us_rowmark_colorhues_cast_acrylic-6.35mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_colorhues_glitter_cast_acrylic_1_8in_engraving: {
    materialId: 'us_rowmark_colorhues_glitter_cast_acrylic',
    variantId: 'us_rowmark_colorhues_glitter_cast_acrylic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_colorhues_glitter_cast_acrylic_1_8in_cutting: {
    materialId: 'us_rowmark_colorhues_glitter_cast_acrylic',
    variantId: 'us_rowmark_colorhues_glitter_cast_acrylic-3.17mm',
    nameKey: 'cutting',
  },
  jpp_translucent_cast_acrylic_1_8in_engraving: {
    materialId: 'us_translucent_cast_acrylic',
    variantId: 'us_translucent_cast_acrylic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_translucent_cast_acrylic_1_8in_cutting: {
    materialId: 'us_translucent_cast_acrylic',
    variantId: 'us_translucent_cast_acrylic-3.17mm',
    nameKey: 'cutting',
  },
  jpp_translucent_cast_acrylic_1_4in_engraving: {
    materialId: 'us_translucent_cast_acrylic',
    variantId: 'us_translucent_cast_acrylic-6.35mm',
    nameKey: 'engraving',
  },
  jpp_translucent_cast_acrylic_1_4in_cutting: {
    materialId: 'us_translucent_cast_acrylic',
    variantId: 'us_translucent_cast_acrylic-6.35mm',
    nameKey: 'cutting',
  },
  jpp_solid_cast_acrylic_1_8in_engraving: {
    materialId: 'us_solid_cast_acrylic',
    variantId: 'us_solid_cast_acrylic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_solid_cast_acrylic_1_8in_cutting: {
    materialId: 'us_solid_cast_acrylic',
    variantId: 'us_solid_cast_acrylic-3.17mm',
    nameKey: 'cutting',
  },
  jpp_solid_cast_acrylic_1_4in_engraving: {
    materialId: 'us_solid_cast_acrylic',
    variantId: 'us_solid_cast_acrylic-6.35mm',
    nameKey: 'engraving',
  },
  jpp_solid_cast_acrylic_1_4in_cutting: {
    materialId: 'us_solid_cast_acrylic',
    variantId: 'us_solid_cast_acrylic-6.35mm',
    nameKey: 'cutting',
  },
  jpp_fluorescent_cast_acrylic_1_8in_engraving: {
    materialId: 'us_fluorescent_cast_acrylic',
    variantId: 'us_fluorescent_cast_acrylic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_fluorescent_cast_acrylic_1_8in_cutting: {
    materialId: 'us_fluorescent_cast_acrylic',
    variantId: 'us_fluorescent_cast_acrylic-3.17mm',
    nameKey: 'cutting',
  },
  jpp_sublimation_cast_acrylic_157in_engraving: {
    materialId: 'us_sublimation_cast_acrylic',
    variantId: 'us_sublimation_cast_acrylic-3.99mm',
    nameKey: 'engraving',
  },
  jpp_sublimation_cast_acrylic_157in_cutting: {
    materialId: 'us_sublimation_cast_acrylic',
    variantId: 'us_sublimation_cast_acrylic-3.99mm',
    nameKey: 'cutting',
  },
  leather_3mm_cutting: { materialId: 'leather', variantId: 'leather-3mm', nameKey: 'cutting' },
  leather_5mm_cutting: { materialId: 'leather', variantId: 'leather-5mm', nameKey: 'cutting' },
  leather_engraving: { materialId: 'leather', nameKey: 'engraving' },
  leather_printing: { materialId: 'leather', nameKey: 'printing' },
  pu_leather_engraving: { materialId: 'pu_leather', nameKey: 'engraving' },
  natural_leather_engraving: { materialId: 'natural_leather', nameKey: 'engraving' },
  dark_brown_leather_engraving: { materialId: 'dark_brown_leather', nameKey: 'engraving' },
  light_brown_leather_engraving: { materialId: 'light_brown_leather', nameKey: 'engraving' },
  light_brown_leather_1mm_cutting: {
    materialId: 'light_brown_leather',
    variantId: 'light_brown_leather-1mm',
    nameKey: 'cutting',
  },
  gloss_leather_printing: { materialId: 'gloss_leather', nameKey: 'printing' },
  jpp_saddle_collection_leather_like_sheet_046in_engraving: {
    materialId: 'us_saddle_collection_leather_like_sheet',
    variantId: 'us_saddle_collection_leather_like_sheet-1.17mm',
    nameKey: 'engraving',
  },
  steel_engraving_spray_engraving: { materialId: 'metal', nameKey: 'engraving' },
  stainless_steel_bw_engraving_diode: { materialId: 'metal', nameKey: 'engraving_diode' },
  metal_bw_engraving: { materialId: 'metal', nameKey: 'engraving' },
  metal_engraving: { materialId: 'metal', nameKey: 'marking' },
  gold_engraving: { materialId: 'gold', nameKey: 'engraving' },
  brass_engraving: { materialId: 'brass', nameKey: 'engraving' },
  brass_light: { materialId: 'brass', nameKey: 'marking_light' },
  brass_dark: { materialId: 'brass', nameKey: 'marking_dark' },
  ti_engraving: { materialId: 'titanium', nameKey: 'engraving' },
  titanium_light: { materialId: 'titanium', nameKey: 'marking_light' },
  titanium_dark: { materialId: 'titanium', nameKey: 'marking_dark' },
  stainless_steel_engraving: { materialId: 'stainless_steel', nameKey: 'engraving' },
  stainless_steel_light: { materialId: 'stainless_steel', nameKey: 'marking_light' },
  stainless_steel_dark: { materialId: 'stainless_steel', nameKey: 'marking_dark' },
  stainless_steel_printing: { materialId: 'stainless_steel', nameKey: 'printing' },
  aluminum_engraving: { materialId: 'aluminum', nameKey: 'engraving' },
  aluminum_light: { materialId: 'aluminum', nameKey: 'marking_light' },
  silver_engraving: { materialId: 'silver', nameKey: 'engraving' },
  iron_engraving: { materialId: 'iron', nameKey: 'engraving' },
  copper: { materialId: 'copper', nameKey: 'marking' },
  copper_dark: { materialId: 'copper', nameKey: 'marking_dark' },
  copper_light: { materialId: 'copper', nameKey: 'marking_light' },
  stainless_steel_304_dark: { materialId: 'stainless_steel_304', nameKey: 'marking_dark' },
  stainless_steel_304_light: { materialId: 'stainless_steel_304', nameKey: 'marking_light' },
  stainless_steel_430_dark: { materialId: 'stainless_steel_430', nameKey: 'marking_dark' },
  stainless_steel_430_light: { materialId: 'stainless_steel_430', nameKey: 'marking_light' },
  galvanized_steel_dark: { materialId: 'galvanized_steel', nameKey: 'marking_dark' },
  galvanized_steel_light: { materialId: 'galvanized_steel', nameKey: 'marking_light' },
  jpp_cermark_lmm6000_stainless_steel__steel_engraving_spray_engraving: {
    materialId: 'us_cermark_lmm6000_stainless_steel',
    nameKey: 'engraving',
    sourceKey: 'steel_engraving_spray_engraving',
  },
  jpp_cermark_ultra_stainless_steel__steel_engraving_spray_engraving: {
    materialId: 'us_cermark_ultra_stainless_steel',
    nameKey: 'engraving',
    sourceKey: 'steel_engraving_spray_engraving',
  },
  jpp_alumamark_products_0_020in_engraving: {
    materialId: 'us_alumamark_products',
    variantId: 'us_alumamark_products-0.51mm',
    nameKey: 'engraving',
  },
  white_abs: { materialId: 'white_abs', nameKey: 'marking' },
  black_abs: { materialId: 'black_abs', nameKey: 'marking' },
  pla_engraving: { materialId: 'pla', nameKey: 'engraving' },
  pvc_dark: { materialId: 'pvc', nameKey: 'marking_dark' },
  pvc_light: { materialId: 'pvc', nameKey: 'marking_light' },
  nylon_engraving: { materialId: 'nylon', nameKey: 'engraving' },
  pc_printing: { materialId: 'pc', nameKey: 'printing' },
  jpp_rowmark_lasermax_engraving_plastic_1_16in_engraving: {
    materialId: 'us_rowmark_lasermax_engraving_plastic',
    variantId: 'us_rowmark_lasermax_engraving_plastic-1.59mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_lasermax_engraving_plastic_1_16in_cutting: {
    materialId: 'us_rowmark_lasermax_engraving_plastic',
    variantId: 'us_rowmark_lasermax_engraving_plastic-1.59mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_lasermax_engraving_plastic_1_8in_engraving: {
    materialId: 'us_rowmark_lasermax_engraving_plastic',
    variantId: 'us_rowmark_lasermax_engraving_plastic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_lasermax_engraving_plastic_1_8in_cutting: {
    materialId: 'us_rowmark_lasermax_engraving_plastic',
    variantId: 'us_rowmark_lasermax_engraving_plastic-3.17mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_32in_engraving: {
    materialId: 'us_rowmark_ada_alternative_engraving_plastic',
    variantId: 'us_rowmark_ada_alternative_engraving_plastic-0.79mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_32in_cutting: {
    materialId: 'us_rowmark_ada_alternative_engraving_plastic',
    variantId: 'us_rowmark_ada_alternative_engraving_plastic-0.79mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_16in_engraving: {
    materialId: 'us_rowmark_ada_alternative_engraving_plastic',
    variantId: 'us_rowmark_ada_alternative_engraving_plastic-1.59mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_16in_cutting: {
    materialId: 'us_rowmark_ada_alternative_engraving_plastic',
    variantId: 'us_rowmark_ada_alternative_engraving_plastic-1.59mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_8in_engraving: {
    materialId: 'us_rowmark_ada_alternative_engraving_plastic',
    variantId: 'us_rowmark_ada_alternative_engraving_plastic-3.17mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_ada_alternative_engraving_plastic_1_8in_cutting: {
    materialId: 'us_rowmark_ada_alternative_engraving_plastic',
    variantId: 'us_rowmark_ada_alternative_engraving_plastic-3.17mm',
    nameKey: 'cutting',
  },
  'jpp_rowmark_flexibrass_.020_engraving_plastic_0_020in_engraving': {
    materialId: 'us_rowmark_flexibrass_020_engraving_plastic',
    variantId: 'us_rowmark_flexibrass_020_engraving_plastic-0.51mm',
    nameKey: 'engraving',
  },
  'jpp_rowmark_flexibrass_.020_engraving_plastic_0_020in_cutting': {
    materialId: 'us_rowmark_flexibrass_020_engraving_plastic',
    variantId: 'us_rowmark_flexibrass_020_engraving_plastic-0.51mm',
    nameKey: 'cutting',
  },
  jpp_craft_plastic_sheet_plastic_0_025in_engraving: {
    materialId: 'us_craft_plastic_sheet_plastic',
    variantId: 'us_craft_plastic_sheet_plastic-0.64mm',
    nameKey: 'engraving',
  },
  jpp_craft_plastic_sheet_plastic_0_025in_cutting: {
    materialId: 'us_craft_plastic_sheet_plastic',
    variantId: 'us_craft_plastic_sheet_plastic-0.64mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_durmark_1_16in_engraving: {
    materialId: 'us_rowmark_durmark',
    variantId: 'us_rowmark_durmark-1.59mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_durmark_1_16in_cutting: {
    materialId: 'us_rowmark_durmark',
    variantId: 'us_rowmark_durmark-1.59mm',
    nameKey: 'cutting',
  },
  jpp_ipi_laser_tuff_1_16in_engraving: {
    materialId: 'us_ipi_laser_tuff',
    variantId: 'us_ipi_laser_tuff-1.59mm',
    nameKey: 'engraving',
  },
  jpp_ipi_laser_tuff_1_16in_cutting: {
    materialId: 'us_ipi_laser_tuff',
    variantId: 'us_ipi_laser_tuff-1.59mm',
    nameKey: 'cutting',
  },
  jpp_rowmark_ultragrave_1_16in_engraving: {
    materialId: 'us_rowmark_ultragrave',
    variantId: 'us_rowmark_ultragrave-1.59mm',
    nameKey: 'engraving',
  },
  jpp_rowmark_ultragrave_1_16in_cutting: {
    materialId: 'us_rowmark_ultragrave',
    variantId: 'us_rowmark_ultragrave-1.59mm',
    nameKey: 'cutting',
  },
  sticker_kiss_cut: { materialId: 'sticker', nameKey: 'kiss_cut' },
  sticker_printing: { materialId: 'sticker', nameKey: 'printing' },
  cardstock_printing: { materialId: 'cardstock', nameKey: 'printing' },
  cardboard_printing: { materialId: 'cardboard', nameKey: 'printing' },
  cardboard_2mm_cutting: { materialId: 'cardboard', variantId: 'cardboard-2mm', nameKey: 'cutting' },
  'cardboard_7.5mm_cutting': { materialId: 'cardboard', variantId: 'cardboard-7.5mm', nameKey: 'cutting' },
  'grey_cardboard_1.5mm_cutting': {
    materialId: 'grey_cardboard',
    variantId: 'grey_cardboard-1.5mm',
    nameKey: 'cutting',
  },
  glass_bw_engraving: { materialId: 'glass', nameKey: 'engraving' },
  glass_printing: { materialId: 'glass', nameKey: 'printing' },
  k9_crystal_contour_dot: { materialId: 'k9_crystal', nameKey: 'contour_dotting' },
  k9_crystal_contour_line: { materialId: 'k9_crystal', nameKey: 'contour_lines' },
  k9_crystal_solid_dot: { materialId: 'k9_crystal', nameKey: 'thick_contour_dotting' },
  slate_engraving: { materialId: 'slate', nameKey: 'engraving' },
  stone: { materialId: 'stone', nameKey: 'marking' },
  flat_stone_printing: { materialId: 'flat_stone', nameKey: 'printing' },
  jpp_slate_products__slate_engraving: {
    materialId: 'us_slate_products',
    nameKey: 'engraving',
    sourceKey: 'slate_engraving',
  },
  rubber_bw_engraving: { materialId: 'rubber', nameKey: 'engraving' },
  rubber_2mm_cutting: { materialId: 'rubber', variantId: 'rubber-2mm', nameKey: 'cutting' },
  silicone_engraving: { materialId: 'silicone', nameKey: 'engraving' },
  denim_1mm_cutting: { materialId: 'denim', variantId: 'denim-1mm', nameKey: 'cutting' },
  fabric_3mm_cutting: { materialId: 'fabric', variantId: 'fabric-3mm', nameKey: 'cutting' },
  fabric_5mm_cutting: { materialId: 'fabric', variantId: 'fabric-5mm', nameKey: 'cutting' },
  fabric_engraving: { materialId: 'fabric', nameKey: 'engraving' },
  fabric_printing: { materialId: 'fabric', nameKey: 'printing' },
  canvas_engraving: { materialId: 'canvas', nameKey: 'engraving' },
  canvas_0_8mm_cutting: { materialId: 'canvas', variantId: 'canvas-1mm', nameKey: 'cutting' },
  canvas_printing: { materialId: 'canvas', nameKey: 'printing' },
  canvas_1mm_cutting: { materialId: 'canvas', variantId: 'canvas-1mm', nameKey: 'cutting' },
  nonwoven_fabric_engraving: { materialId: 'nonwoven_fabric', nameKey: 'engraving' },
  nonwoven_fabric_3mm_cutting: { materialId: 'nonwoven_fabric', variantId: 'nonwoven_fabric-3mm', nameKey: 'cutting' },
  canvas_fabric_printing: { materialId: 'canvas_fabric', nameKey: 'printing' },
  cork_printing: { materialId: 'cork', nameKey: 'printing' },
  jpp_rowmark_lasermag_nain_engraving: { materialId: 'us_rowmark_lasermag', nameKey: 'engraving' },
};
/* eslint-enable perfectionist/sort-objects */
