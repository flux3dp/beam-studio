const MIN_HALF_SIZE = 50;

/**
 * The document-unit region searched for click candidates around a pointer.
 * It must cover the stroke sensor used by getMouseTarget, whose stroke-width is
 * sensorRadius / zoom (a reach of half that from the outline), so outlines stay
 * clickable at every zoom level. It is never smaller than 100 x 100.
 */
const getMouseTargetSearchRegion = (
  pt: { x: number; y: number },
  zoom: number,
  sensorRadius: number,
): { height: number; width: number; x: number; y: number } => {
  const half = Math.max(MIN_HALF_SIZE, sensorRadius / zoom / 2 + 1);

  return { height: 2 * half, width: 2 * half, x: pt.x - half, y: pt.y - half };
};

export default getMouseTargetSearchRegion;
