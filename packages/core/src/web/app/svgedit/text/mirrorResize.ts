type Box = Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>;

// With an axis mirror the local right/bottom edge is the visible left/top.
// Explicit coordinates (e.g. from dragging a handle) already set the anchor.
export function mirrorResize(
  local: Box,
  requested: Partial<Box>,
  matrix: Pick<SVGMatrix, 'a' | 'b' | 'c' | 'd'>,
): Partial<Box> {
  if (matrix.b || matrix.c) return {};

  const position: Partial<Box> = {};

  if (matrix.a === -1 && requested.width !== undefined && requested.x === undefined) {
    position.x = local.x + local.width - requested.width;
  }

  if (matrix.d === -1 && requested.height !== undefined && requested.y === undefined) {
    position.y = local.y + local.height - requested.height;
  }

  return position;
}
