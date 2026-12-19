type Point = { x: number; y: number };

interface Entity {
  end?: Point;
  hidden?: boolean;
  layer?: string;
  lineTypeName?: string;
  start?: Point;
  type: string;
}

export interface DxfDrawing {
  entities: Entity[];
  header?: { extMax?: Point; extMin?: Point; insunits?: number };
  tables?: { layers?: Record<string, { colorNumber: number; flags: number; name: string }> };
}

// Some CAD sheets contain construction lines many metres beyond both edges. Extents can
// also be stale, so this only builds an alternative for the user to preview and choose.
export function withoutOutlyingCenterlines(drawing: DxfDrawing): DxfDrawing | null {
  const { extMax: max, extMin: min } = drawing.header ?? {};

  if (!min || !max || ![min.x, min.y, max.x, max.y].every(Number.isFinite) || max.x <= min.x || max.y <= min.y) {
    return null;
  }

  // Ignore hidden and frozen layers just as the converter does. Build the
  // index lazily since most drawings have no outlying CENTER lines.
  let excluded: Set<string> | undefined;
  const matches = ({ end, hidden, layer, lineTypeName, start, type }: Entity) => {
    if (
      hidden ||
      type !== 'LINE' ||
      !start ||
      !end ||
      !/^CENTER(?:2|X2)?$/i.test(lineTypeName ?? '') ||
      ![start.x, start.y, end.x, end.y].every(Number.isFinite)
    ) {
      return false;
    }

    const spans = (axis: keyof Point, other: keyof Point) =>
      Math.min(start[axis], end[axis]) < min[axis] &&
      Math.max(start[axis], end[axis]) > max[axis] &&
      Math.min(start[other], end[other]) >= min[other] &&
      Math.max(start[other], end[other]) <= max[other];

    if (!spans('x', 'y') && !spans('y', 'x')) return false;

    excluded ??= new Set(
      Object.values(drawing.tables?.layers ?? {})
        .filter((row) => (row.colorNumber ?? 0) < 0 || ((row.flags ?? 0) & 1) !== 0)
        .map((row) => row.name.toUpperCase()),
    );

    return !excluded.has((layer || '0').toUpperCase());
  };

  if (!drawing.entities.some(matches)) return null;

  const entities: DxfDrawing['entities'] = drawing.entities.filter((entity) => !matches(entity));

  if (!entities.length) return null;

  return { ...drawing, entities };
}
