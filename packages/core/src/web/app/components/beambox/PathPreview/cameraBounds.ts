/** CSS px of the machine bed that must stay on screen on each axis (less when the bed or viewport is smaller). */
export const MIN_VISIBLE_BED_PX = 64;

interface Interval {
  max: number;
  min: number;
}

/**
 * Clamps one axis of the camera centre so at least `need` px of the bed stay in the viewport.
 * @param center camera centre on this axis, world units (the viewport centre)
 * @param scale CSS px per world unit
 * @param viewportPx viewport size on this axis, CSS px
 * @param bed bed extent on this axis, world units
 */
const clampAxis = (center: number, scale: number, viewportPx: number, bed: Interval): number => {
  if (!(scale > 0) || !(viewportPx > 0) || !Number.isFinite(center)) return center;

  const bedPx = (bed.max - bed.min) * scale;
  const need = Math.max(0, Math.min(MIN_VISIBLE_BED_PX, bedPx, viewportPx));
  // With the bed spanning [L, R] px in the viewport [0, W], the overlap is at least `need`
  // exactly when R >= need and L <= W - need, i.e. when the centre lies in [lower, upper].
  const slack = (viewportPx / 2 - need) / scale;
  const lower = bed.min - slack;
  const upper = bed.max + slack;

  return Math.min(upper, Math.max(lower, center));
};

/**
 * Returns the camera centre moved by the smallest amount that keeps part of the machine bed in view.
 * The axes are independent; a centre that already shows enough of the bed is returned unchanged.
 */
export const clampCameraCenter = ({
  bed,
  center,
  scale,
  viewport,
}: {
  bed: { x: Interval; y: Interval };
  center: [number, number];
  scale: number;
  viewport: { height: number; width: number };
}): [number, number] => [
  clampAxis(center[0], scale, viewport.width, bed.x),
  clampAxis(center[1], scale, viewport.height, bed.y),
];

/** The bed as drawn in the preview, in world units: job-origin relative, y pointing up. */
export const getPreviewBed = (
  machineWidth: number,
  machineHeight: number,
  jobOrigin?: { x: number; y: number },
): { x: Interval; y: Interval } => {
  const { x = 0, y = 0 } = jobOrigin ?? {};

  return {
    x: { max: machineWidth - x, min: -x },
    y: { max: y, min: -machineHeight + y },
  };
};
