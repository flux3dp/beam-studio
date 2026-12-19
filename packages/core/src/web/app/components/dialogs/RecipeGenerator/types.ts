export type RecipeId = 'coaster' | 'nameplate';

/** A font face picked for the text; `null` in a form means the editor's default font */
export interface FontRef {
  family: string;
  italic?: boolean;
  postscriptName: string;
  weight?: number;
}

export interface LabelPlacement {
  angle?: number;
  size: number;
  text: string;
  x: number;
  y: number;
}

export type TextInk = string | { d: string; em: number; text: string };
export type Mark = string | { d: string; label: LabelPlacement };

export type CoasterShape = 'circle' | 'hexagon' | 'octagon' | 'rounded-square' | 'scallop' | 'shield';
export type FrameStyle = 'bead' | 'corner' | 'double' | 'line' | 'none' | 'sprig';

export type Flourish = 'alpine' | 'deco' | 'fleur' | 'laurel' | 'spark' | 'wave';

export interface TrimSettings {
  accent?: Flourish;
  /** All distances are millimetres. */
  bodyWidth?: number;
  depth?: number;
  diameter?: number;
  gap?: number;
  hideLines?: boolean;
  inset?: number;
  pitch?: number;
  position?: 'both' | 'bottom' | 'top';
  span?: number;
  sparse?: boolean;
  weight?: number;
}

export interface Ornament {
  frame?: FrameStyle;
  /** Element library keys only. The asynchronous build resolves them before geometry is fitted. */
  leftIcon?: string;
  mirror?: boolean;
  rightIcon?: string;
  trim?: TrimSettings;
}

export type Artwork = Record<string, string>;
export type CoasterMotif = 'coffee' | 'flower' | 'heart' | 'leaf' | 'none';
export type NameplateHoles = 'none' | 'pair';

/**
 * What the user typed, as typed: numbers stay strings so a temporarily blank or invalid entry stays
 * visible instead of being replaced. Only a successful import remembers a form.
 */
export interface CoasterForm extends Ornament {
  font: FontRef | null;
  motif: CoasterMotif;
  shape: CoasterShape;
  /** diameter of a circle, side of a rounded square (mm) */
  size: string;
  text: string;
}

export interface NameplateForm extends Ornament {
  font: FontRef | null;
  height: string;
  holes: NameplateHoles;
  text: string;
  width: string;
}

export interface RecipeForms {
  coaster: CoasterForm;
  nameplate: NameplateForm;
}

/** A validated form: numbers in mm, text trimmed (empty when there is none) */
export interface CoasterValues extends Ornament {
  font: FontRef | null;
  motif: CoasterMotif;
  shape: CoasterShape;
  sizeMm: number;
  text: string;
}

export interface NameplateValues extends Ornament {
  font: FontRef | null;
  heightMm: number;
  holes: NameplateHoles;
  text: string;
  widthMm: number;
}

export interface RecipeValues {
  coaster: CoasterValues;
  nameplate: NameplateValues;
}

export type IssueField = 'font' | 'height' | 'size' | 'text' | 'width';

export type FieldIssue =
  | { characters: string[]; code: 'missing_glyphs' }
  | { code: 'decimal' }
  | { code: 'font_unavailable' }
  | { code: 'range'; max: number; min: number }
  | { code: 'required' }
  | { code: 'text_format' }
  | { code: 'too_small' };

export type IssueMap = Partial<Record<IssueField, FieldIssue>>;

export type ParseResult<V> = { issues: IssueMap; ok: false } | { ok: true; values: V };

/** Nominal assembled pose. The part origin is its local bounds centre, with +Y up and +Z out. */
export interface SheetBend {
  angle: number;
  axis: 'x' | 'y';
  end: number;
  radius: number;
  start: number;
}

export interface RecipePart {
  bend?: SheetBend;
  color?: string;
  /** Indices into cut, including the holes of this part. */
  cuts: number[];
  /** Optional hand-painted engraving finish for the 3D model only. */
  engravingColor?: string;
  /** Light engraving on colored acrylic, as in the tree cards. */
  frosted?: boolean;
  /** Shade a panel back, optionally also the indoor part of a floor (half width, half depth, centre Y in mm). */
  interior?: [number, number, number] | true;
  name: string;
  opacity?: number;
  /** Clockwise rotation applied when packing a featured drawing, in radians. */
  packingAngle?: number;
  /** Preview faces in reference scene units relative to the first cut's initial move. */
  panels?: Array<Pick<RecipePart, 'name' | 'position' | 'rotation'> & { d: string }>;
  /** XYZ in mm. */
  position: [number, number, number];
  /** Unit quaternion XYZW. */
  rotation: [number, number, number, number];
  /** Preview-only displacement in mm. Never applied to the inserted assembly. */
  spread?: [number, number, number];
  stitchMm?: number;
  thickness: number;
}

/**
 * One resolved build: the same result drives the preview and the import. Path data is in scene units
 * (10 per mm), with the design's top-left corner at the origin.
 */
export interface RecipeBuild {
  /** Closed contours to cut, unfilled: internal holes first, the outer boundary last */
  cut: string[];
  /** Filled outlines to engrave (motif, lettering) */
  engrave: string[];
  /** Explicitly place engraving on page one of a multi-sheet design. */
  engraveOnFirstPage?: boolean;
  /** Alternative to engraveOnFirstPage. One exhaustive list of engraving indices per cut sheet. */
  engravePages?: number[][];
  /** The face the lettering was outlined with; null when there is no text */
  font: FontRef | null;
  heightMm: number;
  /** Engraving index to native text. The path at this index is only for preview and validation. */
  labels?: Record<number, LabelPlacement>;
  /** One cut-index list per sheet. Paths are page-local. */
  pages?: number[][];
  /** Optional partition of the cuts into pieces for Assembly Lab. */
  parts?: RecipePart[];
  /** Final engraving paths that form the rim, for measuring the cup preview. */
  rimCount?: number;
  /** Single-sheet fold paths. Lengths are native SVG scene units like cut geometry. */
  score?: { dash?: [number, number]; paths: string[] };
  /** Optional object-to-camera direction for a featured elevation. */
  viewDirection?: RecipePart['position'];
  widthMm: number;
}

export type GeometryResult = { build: Omit<RecipeBuild, 'font'>; ok: true } | { issues: IssueMap; ok: false };

export interface Dimensions {
  heightMm: number;
  widthMm: number;
}
