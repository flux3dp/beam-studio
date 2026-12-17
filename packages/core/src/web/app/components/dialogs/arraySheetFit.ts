export interface SheetDimensions {
  gap: null | number;
  height: null | number;
  margin: null | number;
  width: null | number;
}

/** Units match the displayed spacing fields. Never round the pitch down into a smaller gap. */
export const calculateSheetFit = (
  { gap, height, margin, width }: SheetDimensions,
  itemWidth: number,
  itemHeight: number,
  precision: number,
) => {
  if (
    width == null ||
    height == null ||
    gap == null ||
    margin == null ||
    ![width, height, gap, margin, itemWidth, itemHeight].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    gap < 0 ||
    margin < 0 ||
    itemWidth <= 0 ||
    itemHeight <= 0
  ) {
    return null;
  }

  const axis = (extent: number, size: number) => {
    const factor = 10 ** precision;
    const pitch = Math.ceil((size + gap) * factor - 1e-9) / factor;
    const afterFirst = extent - 2 * margin - size;
    const count = Math.max(0, 1 + Math.floor((afterFirst + 1e-9) / pitch));
    const remaining = afterFirst - Math.max(0, count - 1) * pitch;

    const rounded = Number(remaining.toFixed(precision));

    // If the very first item misses the sheet, even a sub-unit shortfall
    // must remain distinguishable from an exact fit.
    return { count, pitch, remaining: !count && rounded === 0 ? Number(remaining.toPrecision(2)) : rounded };
  };

  const x = axis(width, itemWidth);
  const y = axis(height, itemHeight);
  const total = x.count * y.count;

  if (!Number.isSafeInteger(total)) return null;

  return {
    data: { column: x.count, dx: x.pitch, dy: y.pitch, row: y.count },
    remainingX: x.remaining,
    remainingY: y.remaining,
    total,
  };
};
