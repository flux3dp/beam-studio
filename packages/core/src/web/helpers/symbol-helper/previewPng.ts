/** Encode directly to the preview blob. Large symbols otherwise allocate a base64
 * string on the UI thread just to fetch it back into a blob. The caller owns the URL. */
export async function previewPngUrl(canvas: HTMLCanvasElement): Promise<string> {
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));

  if (png) return URL.createObjectURL(png);

  // Retain the old encoder for browsers that cannot produce a blob for this canvas.
  const response = await fetch(canvas.toDataURL('image/png'));

  return URL.createObjectURL(await response.blob());
}
