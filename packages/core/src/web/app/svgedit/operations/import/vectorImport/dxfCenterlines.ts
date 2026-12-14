type Point = { x: number; y: number };

interface Entity {
  end?: Point;
  lineTypeName?: string;
  start?: Point;
  type: string;
}

export interface DxfDrawing {
  entities: Entity[] & { skipped?: Set<string> };
  header?: { extMax?: Point; extMin?: Point; insunits?: number };
}

// Some CAD sheets contain construction lines many metres beyond both edges. Extents can
// also be stale, so this only builds an alternative for the user to preview and choose.
export function withoutOutlyingCenterlines(drawing: DxfDrawing): DxfDrawing | null {
  const { extMax: max, extMin: min } = drawing.header ?? {};

  if (!min || !max || ![min.x, min.y, max.x, max.y].every(Number.isFinite) || max.x <= min.x || max.y <= min.y) {
    return null;
  }

  const matches = ({ end, lineTypeName, start, type }: Entity) => {
    if (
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

    return spans('x', 'y') || spans('y', 'x');
  };

  if (!drawing.entities.some(matches)) return null;

  const entities: DxfDrawing['entities'] = drawing.entities.filter((entity) => !matches(entity));

  if (!entities.length) return null;

  // The DXF parser keeps unknown entity names as a property of this array.
  entities.skipped = drawing.entities.skipped;

  return { ...drawing, entities };
}
