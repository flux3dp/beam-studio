import type { LayerEntry, LayerRow, ObjectEntry, ObjectRow, Projection, ProtectionReason, Row } from './types';

export const getProtection = (layer: LayerEntry, entry: ObjectEntry): null | ProtectionReason => {
  if (layer.isHidden) return 'layer-hidden';

  if (layer.isLocked) return 'layer-locked';

  if (entry.isHidden) return 'object-hidden';

  return null;
};

export const normalizeQuery = (query: string): string => query.trim().toLowerCase();

interface FlattenOptions {
  /** Layers the user opened (outside a search) */
  expanded: ReadonlySet<string>;
  /** Normalised query; empty when not searching */
  query: string;
  /** Layers the user closed during the current search */
  searchCollapsed: ReadonlySet<string>;
}

export interface FlatRows {
  /** Object rows hidden by the query, keyed by object key; empty when not searching */
  filteredOut: ReadonlySet<string>;
  /** Objects that match the query (all objects when not searching) */
  matchCount: number;
  rows: Row[];
}

/**
 * The list's visible sequence: layer headings, each followed by its objects when open. While
 * searching, only layers with matches appear and they open by themselves; a layer whose name
 * matches brings all of its objects.
 */
export const flattenRows = (projection: Projection, { expanded, query, searchCollapsed }: FlattenOptions): FlatRows => {
  const rows: Row[] = [];
  const filteredOut = new Set<string>();
  // Suffixes are assigned after cached entries are read and can change as
  // siblings are added or removed. Only inspect them for searches with '#'.
  const searchSuffix = query.includes('#');
  let matchCount = 0;
  const visible: Array<{ layer: LayerEntry; objects: ObjectEntry[] }> = [];

  projection.layers.forEach((layer) => {
    if (!query) {
      visible.push({ layer, objects: layer.objects });

      return;
    }

    const objects = layer.displayName.toLowerCase().includes(query)
      ? layer.objects
      : layer.objects.filter(
          (entry) =>
            entry.searchText.includes(query) ||
            (searchSuffix && entry.suffix && `${entry.label} ${entry.suffix}`.toLowerCase().includes(query)),
        );

    if (objects.length !== layer.objects.length) {
      const matched = new Set(objects);

      layer.objects.forEach((entry) => {
        if (!matched.has(entry)) filteredOut.add(entry.key);
      });
    }

    if (objects.length > 0) visible.push({ layer, objects });
  });

  visible.forEach(({ layer, objects }, index) => {
    const isExpanded = query ? !searchCollapsed.has(layer.key) : expanded.has(layer.key);
    const heading: LayerRow = {
      expanded: isExpanded,
      key: layer.key,
      kind: 'layer',
      layer,
      matchCount: objects.length,
      posInSet: index + 1,
      setSize: visible.length,
    };

    matchCount += objects.length;
    rows.push(heading);

    if (!isExpanded) return;

    objects.forEach((entry, position) => {
      const row: ObjectRow = {
        entry,
        key: entry.key,
        kind: 'object',
        layer,
        posInSet: position + 1,
        protection: getProtection(layer, entry),
        setSize: objects.length,
      };

      rows.push(row);
    });
  });

  return { filteredOut, matchCount, rows };
};

/**
 * The editable objects between two rows, inclusive, in visible order. Layer headings and protected
 * rows are skipped. Null when either end is not on screen in the current sequence.
 */
export const getRange = (rows: Row[], fromKey: string, toKey: string): null | ObjectEntry[] => {
  const from = rows.findIndex((row) => row.key === fromKey);
  const to = rows.findIndex((row) => row.key === toKey);

  if (from < 0 || to < 0) return null;

  const [start, end] = from <= to ? [from, to] : [to, from];
  const range: ObjectEntry[] = [];

  for (let i = start; i <= end; i += 1) {
    const row = rows[i];

    if (row.kind === 'object' && !row.protection) range.push(row.entry);
  }

  return range;
};
