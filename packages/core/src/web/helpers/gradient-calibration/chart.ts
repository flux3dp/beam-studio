import type { Chart } from './model';
import { chartSize } from './model';

// The normalized geometry and four corner marks are the on-material WASM protocol.
// A shared origin prevents rounding drift when the passes land on different layers.
export const renderChart = (chart: Chart, demo = false, pass?: number): HTMLCanvasElement => {
  const { columns, settings } = chart;
  const scale = columns === 256 ? 24 : 40;
  const canvas = document.createElement('canvas');
  const { height: h, width: w } = chartSize({ ...chart, size: 1 });

  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);

  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.scale(scale, scale);

  if (pass === undefined) {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, h);
  }

  if (pass === undefined || pass === 0) {
    for (const x of [1.5, w - 1.5]) {
      for (const y of [1.5, h - 1.5]) {
        ctx.fillStyle = 'black';
        ctx.fillRect(x - 1, y - 1, 2, 2);

        if (pass === undefined) {
          ctx.fillStyle = 'white';
          ctx.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
        } else {
          ctx.clearRect(x - 0.6, y - 0.6, 1.2, 1.2);
        }
      }
    }
    ctx.fillStyle = 'black';
    ctx.fillRect(1.28, 1.28, 0.44, 0.44);
  }

  settings.forEach(({ power, speed }, row) => {
    if (pass !== undefined && row !== pass) return;

    // Deliberately synthetic non-linear paint and lighting. Never treated as a machine model.
    const depth = 0.28 + (0.6 * power) / (power + speed * 0.12);

    for (let i = 0; i < 256; i++) {
      const gray = demo ? Math.round(255 * (1 - depth * Math.pow(i / 255, 1.25 + 0.3 * row))) : 255 - i;

      if (pass !== undefined && !i) continue;

      ctx.fillStyle = 'rgb(' + [gray, gray, gray].join(',') + ')';
      ctx.fillRect(3 + (i % columns), 3.375 + Math.floor((row * 256 + i) / columns) * 1.75, 1, 1);
    }
  });

  if (demo) {
    const light = ctx.createLinearGradient(0, 0, w, h);

    light.addColorStop(0, '#b5a084');
    light.addColorStop(0.6, '#f9eacd');
    light.addColorStop(1, '#cab696');
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();

  return canvas;
};
