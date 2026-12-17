// Legacy grayscale imports apply the EXIF transform to the browser-decoded
// image. Trace the same frame, including reflections and swapped dimensions.
export const drawOrientedBitmap = (
  ctx: CanvasRenderingContext2D,
  bitmap: HTMLImageElement | ImageBitmap,
  width: number,
  height: number,
  orientation: number,
) => {
  const { canvas } = ctx;
  const swap = orientation >= 5 && orientation <= 8;
  const quarterTurns = [0, 0, 0, 2, 2, 1, 1, -1, -1][orientation] ?? 0;

  const w = swap ? height : width;
  const h = swap ? width : height;

  canvas.width = w;
  canvas.height = h;
  ctx.save();
  ctx.translate(w / 2, h / 2);

  if ([2, 4, 5, 7].includes(orientation)) ctx.scale(-1, 1);

  ctx.rotate((quarterTurns * Math.PI) / 2);
  ctx.drawImage(bitmap, -width / 2, -height / 2, width, height);
  ctx.restore();
};
