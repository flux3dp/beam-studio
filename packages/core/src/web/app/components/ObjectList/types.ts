/** The type glyph drawn at the start of an object row */
export type GlyphKind =
  | 'ellipse'
  | 'group'
  | 'image'
  | 'imported'
  | 'line'
  | 'passThrough'
  | 'path'
  | 'polygon'
  | 'rect'
  | 'text'
  | 'textBox'
  | 'textPath';

/** Why an object row is read-only */
export type ProtectionReason = 'layer-hidden' | 'layer-locked' | 'object-hidden';

export interface ObjectEntry {
  /** The editor's selection target for this row (a one-child link wrapper resolves to its child) */
  element: SVGElement;
  glyph: GlyphKind;
  /** The element's SVG ID, if any; never assigned by the list */
  id: null | string;
  /** Hidden on its own (display="none"), not through its layer */
  isHidden: boolean;
  /** Session-local identity: stable while the element lives, unique even with missing or duplicate IDs */
  key: string;
  /** What the row reads: the object name, an existing title, the text, or the type */
  label: string;
  layerKey: string;
  /** A real group's direct artwork members */
  memberCount: null | number;
  /** The saved custom name (`data-object-name`), if any */
  name: null | string;
  /** Lower-case text the search matches against: name, title, text, type and SVG ID */
  searchText: string;
  /** Tells apart rows whose labels are equal within one layer */
  suffix: null | string;
  typeLabel: string;
}

export interface LayerEntry {
  color: string;
  /** The name the list shows and searches */
  displayName: string;
  group: SVGGElement;
  isFullColor: boolean;
  isHidden: boolean;
  isLocked: boolean;
  /** Session-local identity of the layer group; survives a rename and a resync */
  key: string;
  /** The layer's logical name, its key for layer operations (docs/prd/multi-canvas.md, "Layer names") */
  name: string;
  /** Direct artwork, frontmost first */
  objects: ObjectEntry[];
}

export interface Projection {
  byElement: Map<Element, ObjectEntry>;
  byKey: Map<string, ObjectEntry>;
  layerByKey: Map<string, LayerEntry>;
  /** Frontmost layer first */
  layers: LayerEntry[];
  total: number;
}

export interface LayerRow {
  expanded: boolean;
  key: string;
  kind: 'layer';
  layer: LayerEntry;
  /** Objects shown under this heading: all of them, or the matches while searching */
  matchCount: number;
  posInSet: number;
  setSize: number;
}

export interface ObjectRow {
  entry: ObjectEntry;
  key: string;
  kind: 'object';
  layer: LayerEntry;
  posInSet: number;
  protection: null | ProtectionReason;
  setSize: number;
}

export type Row = LayerRow | ObjectRow;
