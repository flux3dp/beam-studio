/** Tint the alpha mask of the raised material, preserving partial coverage at bevels. */
export function tintSurface(canvas: HTMLCanvasElement, side: 'die' | 'paper') {
  const ctx = canvas.getContext('2d')!;

  ctx.globalCompositeOperation = 'source-in';

  if (side === 'paper') {
    ctx.fillStyle = '#ab2820';
  } else {
    const light = ctx.createLinearGradient(0, 0, canvas.width * 0.45, canvas.height);

    light.addColorStop(0, '#f3a597');
    light.addColorStop(0.5, '#df766d');
    light.addColorStop(1, '#c14a47');
    ctx.fillStyle = light;
  }

  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = 'source-over';
}

/** Fixed grain keeps the same imperfections when changing views or editing text. */
export function addInkGrain(canvas: HTMLCanvasElement) {
  const { height, width } = canvas;
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.getImageData(0, 0, width, height);
  let seed = 77;

  for (let i = 3; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;

    const n = seed / 0x100000000;

    pixels.data[i] *= n < 0.032 ? 0.18 : 0.74 + n * 0.26;
  }
  ctx.putImageData(pixels, 0, 0);
}
