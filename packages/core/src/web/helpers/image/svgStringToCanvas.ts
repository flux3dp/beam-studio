export const svgStringToCanvas = (svgString: string, width: number, height: number): Promise<HTMLCanvasElement> => {
  const tempCanvas = document.createElement('canvas');

  tempCanvas.width = width;
  tempCanvas.height = height;

  const ctx = tempCanvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) return Promise.reject(new Error('Could not create a 2D canvas for SVG rendering'));

  const svgUrl = `data:image/svg+xml; charset=utf8, ${encodeURIComponent(svgString)}`;
  const img = new Image();

  return new Promise((resolve, reject) => {
    img.onerror = () => reject(new Error('Failed to render SVG image'));
    img.onload = () => {
      try {
        ctx.drawImage(img, 0, 0, width, height);
        resolve(tempCanvas);
      } catch (error) {
        reject(error);
      }
    };
    img.src = svgUrl;
  });
};

export default svgStringToCanvas;
