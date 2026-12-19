import type paper from 'paper';

import type { ILang } from '@core/interfaces/ILang';
import type { KeysWithType } from '@core/interfaces/utils';

export interface Mount {
  radius: number;
  x: number;
  y: number;
}

export interface KeyChainShape {
  /** Bounds of the base region in paper coordinates (used by viewBox + export shifts). */
  bounds: paper.Rectangle;
  /** Text + element decoration nodes, split by layer destination. */
  decorations: { emboss: SVGElement[]; engraving: SVGElement[]; refPaths: SVGPathElement[] };
  /** Design view: result + decorations + inner path overlaid. Consumers must `.cloneNode(true)`. */
  designSvg: SVGSVGElement;
  embossBounds?: Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>;
  /** Exploded view: design content + inner path translated below the base. */
  explodedSvg: SVGSVGElement;
  /** Clone of the cached inner path (text glyphs). null when there is no inner geometry. */
  innerPath: null | paper.PathItem;
  invalidPunch?: boolean;
  missingText?: boolean;
  /** Attachment points in design coordinates, for the 3D preview only. */
  mounts?: Mount[];
  /** Clone of basePath after holes are punched. Used for layer 1 export and SVG generation. */
  resultBasePath: paper.PathItem;
}

export type HoleType = 'punch' | 'ring';
export interface HoleOptionValues {
  diameter: number;
  enabled: boolean;
  offset: number;
  position: number;
  thickness: number;
  type: HoleType;
}

export interface HoleOptionDef {
  /** Fixed mm value added to the user's offset to shift the hole's baseline distance from the path. */
  baseOffset?: number;
  defaults: HoleOptionValues;
  /** Per-field visibility: maps field name → hole types that show it. Unlisted fields always visible. */
  fieldVisibility?: Partial<Record<keyof HoleOptionValues, HoleType[]>>;
  id: string;
  label?: string;
  /** Percentage (0–100) added to the user's position to shift the 0% baseline along the path. */
  positionOffset?: number;
  startPositionRef: KeysWithType<paper.Rectangle, paper.Point>;
}

export interface TextOptionValues {
  emboss: boolean;
  enabled: boolean;
  font: {
    family: string;
    postscriptName: string;
    style: string;
  };
  fontSize: number;
  letterSpacing: number;
  lineSpacing: number;
  text: string;
}

interface TextOptionDefBase {
  defaults: Omit<TextOptionValues, 'font'>;
  id: string;
  label?: string;
}

interface BoundsTextOptionDef extends TextOptionDefBase {
  bounds: { height: number; width: number; x: number; y: number };
}

interface PathTextOptionDef extends TextOptionDefBase {
  path: string;
}

export type TextOptionDef = BoundsTextOptionDef | PathTextOptionDef;

export interface ElementOptionValues {
  emboss: boolean;
  enabled: boolean;
  /** Shape key in format "mainType/fileName", e.g. "basic/icon-heart1" */
  shapeKey: string;
}

export interface ElementOptionDef {
  bounds: { height: number; width: number; x: number; y: number };
  defaults: ElementOptionValues;
  id: string;
  label?: string;
  options: string[];
}

export interface DecorationOptionValues {
  emboss: boolean;
  enabled: boolean;
  selectedKey: string;
}

export interface DecorationPathOptionDef {
  defaults: DecorationOptionValues;
  id: string;
  /** Ordered keys into DECORATION_PATHS — first key is the default selection. */
  options: string[];
}

export interface ShapeVariant {
  defaultSize?: { dimension: SizeDimension; value: number };
  defaultViewBox?: { height: number; width: number; x: number; y: number };
  key: string;
  options?: {
    decorationPaths?: DecorationPathOptionDef[];
    elements?: ElementOptionDef[];
    holes?: HoleOptionDef[];
    texts?: TextOptionDef[];
  };
  svgContent: string;
}

export type ShapeElementPositionRef = 'bottomCenter' | 'leftCenter' | 'rightCenter' | 'topCenter';

export interface CustomShapeTextValues {
  font: {
    family: string;
    postscriptName: string;
    style: string;
  };
  fontSize: number;
  letterSpacing: number;
  lineSpacing: number;
  text: string;
}

export interface CustomShapeElementValues {
  enabled: boolean;
  shapeKey: string;
  size: number;
}

export interface CustomShapeTextOptionDef {
  defaults: Omit<CustomShapeTextValues, 'font'>;
  label?: string;
}

export interface CustomShapeElementOptionDef {
  defaults: CustomShapeElementValues;
  label?: string;
  options: string[];
  positionRef: ShapeElementPositionRef;
}

export type SizeDimension = 'height' | 'width';

export interface KeyChainCategory {
  defaultSize: { dimension: SizeDimension; value: number };
  defaultViewBox: { height: number; width: number; x: number; y: number };
  id: string;
  isCustomShape?: boolean;
  nameKey: KeysWithType<ILang['keychain_generator']['types'], string>;
  options: {
    customShapeElement?: CustomShapeElementOptionDef;
    customShapeText?: CustomShapeTextOptionDef;
    decorationPaths?: DecorationPathOptionDef[];
    elements?: ElementOptionDef[];
    holes?: HoleOptionDef[];
    texts?: TextOptionDef[];
    variants?: ShapeVariant[];
  };
  svgContent: string;
  thumbnail: string;
}

export interface KeyChainState {
  categoryId: string;
  customShapeElement: CustomShapeElementValues;
  customShapeText: CustomShapeTextValues;
  decorationPaths: Record<string, DecorationOptionValues>;
  elements: Record<string, ElementOptionValues>;
  holes: Record<string, HoleOptionValues>;
  outlineOffset: number;
  /** Size as a percentage of the category's default size. 100 = default. Drives `size.value`. */
  ratio: number;
  size: { dimension: SizeDimension; value: number };
  texts: Record<string, TextOptionValues>;
  variantKey: string;
}
