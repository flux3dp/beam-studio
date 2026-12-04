/** What a task file says it covers, mm, in the file's own coordinates (the FILE chunk of an fcode v2 file). */
export interface TaskBounds {
  maxX: number;
  maxY: number;
  minX: number;
  minY: number;
}

export const readTaskBounds = async (task: Blob): Promise<null | TaskBounds> => {
  try {
    const head = new Uint8Array(await task.slice(0, 16).arrayBuffer());

    if (new TextDecoder().decode(head.slice(8, 12)) !== 'FILE') return null;

    const length = new DataView(head.buffer).getUint32(12, true);
    const meta = JSON.parse(new TextDecoder().decode(await task.slice(16, 16 + length).arrayBuffer())) as Record<string, unknown>;
    const bounds = { maxX: Number(meta.max_x), maxY: Number(meta.max_y), minX: Number(meta.min_x), minY: Number(meta.min_y) };

    return Object.values(bounds).every(Number.isFinite) ? bounds : null;
  } catch {
    return null;
  }
};

/**
 * Whether a task stays where its coupon was meant to go: within `margin` mm of the coupon's rectangle (the
 * gantry backs off a few mm before a park, which the bounds include). A task that does not is never sent.
 */
export const taskIsInPlace = (
  bounds: TaskBounds,
  origin: { x: number; y: number },
  size: { heightMm: number; widthMm: number },
  margin = 10,
): boolean =>
  bounds.minX >= origin.x - margin &&
  bounds.minY >= origin.y - margin &&
  bounds.maxX <= origin.x + size.widthMm + margin &&
  bounds.maxY <= origin.y + size.heightMm + margin;
