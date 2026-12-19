type Point = { x: number; y: number };

interface Entity {
  end?: Point;
  hidden?: boolean;
  layer?: string;
  lineTypeName?: string;
  start?: Point;
  type: string;
}

interface Layer {
  colorNumber: number;
  flags: number;
  lineTypeName?: string;
  name: string;
}

export interface DxfDrawing {
  entities: Entity[];
  header?: { extMax?: Point; extMin?: Point; insunits?: number };
  tables?: { layers?: Record<string, Layer> };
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
  let layers: Map<string, Layer> | undefined;
  const center = /^CENTER(?:2|X2)?$/i;
  const matches = ({ end, hidden, layer, lineTypeName, start, type }: Entity) => {
    if (hidden || type !== 'LINE' || !start || !end) return false;

    // The default linetype is BYLAYER even when group code 6 is absent.
    const inherits = !lineTypeName || /^BYLAYER$/i.test(lineTypeName);

    if (inherits ? !drawing.tables?.layers : !center.test(lineTypeName)) return false;

    if (![start.x, start.y, end.x, end.y].every(Number.isFinite)) return false;

    const spans = (axis: keyof Point, other: keyof Point) =>
      Math.min(start[axis], end[axis]) < min[axis] &&
      Math.max(start[axis], end[axis]) > max[axis] &&
      Math.min(start[other], end[other]) >= min[other] &&
      Math.max(start[other], end[other]) <= max[other];

    if (!spans('x', 'y') && !spans('y', 'x')) return false;

    layers ??= new Map(Object.values(drawing.tables?.layers ?? {}).map((row) => [row.name.toUpperCase(), row]));

    const row = layers.get((layer || '0').toUpperCase());

    if (row && (row.colorNumber < 0 || row.flags & 1)) return false;

    return !inherits || center.test(row?.lineTypeName ?? '');
  };

  if (!drawing.entities.some(matches)) return null;

  const entities: DxfDrawing['entities'] = drawing.entities.filter((entity) => !matches(entity));

  if (!entities.length) return null;

  return { ...drawing, entities };
}
