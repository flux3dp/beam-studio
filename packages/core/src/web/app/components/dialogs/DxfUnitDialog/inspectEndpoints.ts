export interface Vertex {
  bulge?: number;
  x: number;
  y: number;
}
interface Source {
  entities: Array<{
    closed?: boolean;
    extrusionX?: number;
    extrusionY?: number;
    extrusionZ?: number;
    hidden?: boolean;
    layer?: string;
    type: string;
    unsupported?: boolean;
    vertices?: Vertex[];
  }>;
  tables?: { layers?: Record<string, { colorNumber: number; flags: number; name: string }> };
}

export function inspectEndpoints(drawing: Source) {
  const hidden = new Set(
    Object.values(drawing.tables?.layers ?? {})
      .filter((layer) => layer.colorNumber < 0 || layer.flags & 1)
      .map((layer) => String(layer.name ?? '').toUpperCase()),
  );

  return drawing.entities.flatMap((entity, i) => {
    const { closed = false, layer = '0', vertices } = entity;

    if (
      entity.type !== 'LWPOLYLINE' ||
      entity.hidden ||
      entity.unsupported ||
      typeof layer !== 'string' ||
      hidden.has(layer.toUpperCase()) ||
      entity.extrusionX ||
      entity.extrusionY ||
      (entity.extrusionZ !== undefined && entity.extrusionZ !== 1) ||
      !Array.isArray(vertices) ||
      vertices.length < 2 ||
      vertices.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.bulge)
    ) {
      return [];
    }

    const start = vertices[0];
    const end = closed ? start : vertices[vertices.length - 1];
    const gap = Math.hypot(start.x - end.x, start.y - end.y);

    if (!Number.isFinite(gap)) return [];

    return [{ closed, end, gap, layer, number: i + 1, start, vertices }];
  });
}

export type EndpointRow = ReturnType<typeof inspectEndpoints>[number];

export function outline({ closed, end, gap, start, vertices }: EndpointRow, zoom: boolean) {
  let left = start.x,
    right = start.x,
    top = start.y,
    bottom = start.y;

  for (const { x, y } of vertices) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }

  const detail = zoom && gap > 0;
  const cx = detail ? (start.x + end.x) / 2 : (left + right) / 2;
  const cy = detail ? (start.y + end.y) / 2 : (top + bottom) / 2;
  // A flat drawing has only one limiting dimension, regardless of its drawing units.
  const fit = Math.min(280 / (right - left), 96 / (top - bottom));
  const scale = detail ? 72 / gap : Number.isFinite(fit) ? fit : 1;
  const project = ({ x, y }: Vertex) => [160 + (x - cx) * scale, 64 - (y - cy) * scale];

  return {
    a: project(start),
    b: project(end),
    d: 'M' + vertices.map((v) => project(v).join(' ')).join('L') + (closed ? 'Z' : ''),
  };
}
