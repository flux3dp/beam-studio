// Run from the repo root. Writes new SVG files only, outside the bundled assets.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from './dependency.mjs';

const folder = process.argv[2];
if (!folder) throw Error('Pass an output directory');
mkdirSync(folder, { recursive: true });
const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const coordinate = (x) => Math.round(x * 100) / 100;
const colors = ['#13435B', '#196D77', '#4F9474', '#D09344', '#963C29', '#532F46'];
const palette = (i) => colors[i % colors.length];
function save(name, content, scale = 1) {
  const header =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' +
    300 * scale +
    'mm" height="' +
    200 * scale +
    'mm" viewBox="0 0 1200 800">';
  const xml = header + content + '</svg>\n';
  writeFileSync(join(folder, name + '.svg'), xml, { flag: 'wx' });
  console.log(name, Buffer.byteLength(xml));
}
function islands(cols, rows, vertices) {
  return many(rows * cols, (i) => {
    const x = i % cols,
      y = Math.floor(i / cols);
    const h = 2 * Math.sin(x * 0.09) + 1.4 * Math.cos(y * 0.17) + Math.sin((x + y) * 0.19);
    const d = many(vertices, (j) => {
      const a = (2 * Math.PI * j) / vertices;
      const r =
        0.36 +
        0.053 * Math.sin(a * 5 + i) +
        0.04 * Math.sin(a * 13 + i * 0.7) +
        0.032 * Math.cos(a * 25 + i * 0.2) +
        0.015 * Math.sin(a * 41 + i);
      return (
        (j ? 'L' : 'M') +
        coordinate(((x + 0.5 + r * Math.cos(a)) * 1200) / cols) +
        ' ' +
        coordinate(((y + 0.5 + r * Math.sin(a)) * 800) / rows)
      );
    });
    return (
      '<path id="island-' +
      i +
      '" fill="none" stroke="' +
      palette(Math.round(((h + 4.5) * 5) / 9)) +
      '" stroke-width="0.65" d="' +
      d +
      'Z"/>'
    );
  });
}
save('01-coast-3000', islands(75, 40, 200));
save('02-map-12000', islands(150, 80, 24));

function spiral(count, pitch) {
  const coords = many(count, (i) => {
    const a = i * 0.004,
      r = (45 + i * pitch) * (1 + 0.06 * Math.cos(7 * a) + 0.035 * Math.cos(24 * a) + 0.02 * Math.sin(77 * a));
    return (i ? 'L' : 'M') + coordinate(600 + 1.5 * r * Math.cos(a)) + ' ' + coordinate(400 + r * Math.sin(a));
  });
  return '<path id="spiral" fill="none" stroke="#125580" stroke-width=".55" d="' + coords + '"/>';
}

// Keep the old benchmarks and cover both sides of the 2.3.1 import limit.
save('03-spiral-200000', spiral(200000, 0.00152));
save('09-spiral-120000', spiral(120000, 0.00252));
save('11-wall-map-1200mm', islands(80, 50, 50), 4);
save('12-spiral-250000', spiral(250000, 0.001216));
save('13-spiral-250001', spiral(250001, 0.001216));

save(
  '04-topography-24-layers',
  many(
    24,
    (k) =>
      '<g id="band-' +
      k +
      '" stroke="' +
      palette(k) +
      '" fill="none" stroke-width=".38">' +
      many(
        10,
        (j) =>
          '<g transform="translate(0 ' +
          coordinate(52 + (10 * k + j) * 2.9) +
          ')">' +
          many(20, (i) => {
            const point = (t) =>
              coordinate(29 * Math.sin(t / 132 + k * 0.43 + j * 0.043) + 19 * Math.cos(t / 59 - k * 0.51 - j * 0.051));
            const x = 20 + i * 58;
            return (
              '<path d="M' +
              x +
              ' ' +
              point(x) +
              'C' +
              (x + 18) +
              ' ' +
              point(x + 18) +
              ' ' +
              (x + 40) +
              ' ' +
              point(x + 40) +
              ' ' +
              (x + 58) +
              ' ' +
              point(x + 58) +
              '"/>'
            );
          }) +
          '</g>',
      ) +
      '</g>',
  ),
);
save(
  '05-tiles-4096',
  '<defs><g id="leaf"><path d="M0 -5Q9 0 0 5Q-9 0 0 -5Z"/><path d="M0 -3V3"/></g></defs>' +
    many(
      64,
      (i) =>
        '<g id="row-' +
        i +
        '" transform="translate(0 ' +
        (22 + 12 * i) +
        ')" fill="none" stroke="' +
        palette(Math.floor(i / 6)) +
        '">' +
        many(
          64,
          (j) =>
            '<use xlink:href="#leaf" transform="translate(' +
            (33 + 18 * j) +
            ' 0) rotate(' +
            coordinate(90 * Math.sin(0.15 * i + 0.18 * j)) +
            ')"/>',
        ) +
        '</g>',
    ),
);

const browser = await launch();
try {
  const page = await browser.newPage();
  // The raster data is synthesized locally. No external image files or fonts are needed.
  async function raster(width, type, variant) {
    return page.evaluate(
      ({ width, type, variant }) => {
        const height = (width * 2) / 3;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const row = ctx.createImageData(width, 1);
        const xs = Array.from({ length: width }, (_, x) => (x / width) * 12);
        for (let j = 0; j < height; j++) {
          const y = (j / height) * 8,
            phase = Math.sin(1.8 * y + variant),
            wave = Math.cos(2.4 * y);
          for (let i = 0; i < width; i++) {
            const x = xs[i];
            const z =
              Math.sin(x + 0.8 * phase) +
              0.56 * Math.cos(x * 2.6 - y * 0.81 + wave) +
              0.32 * Math.sin(y * 4.1 + x * 1.2) +
              0.13 * Math.sin(11 * x + 2 * phase);
            const t = Math.min(1, Math.max(0, (z + 2) / 4));
            const edge = Math.abs(((t * 23) % 1) - 0.5) < 0.055;
            const k = i * 4;
            row.data[k] = edge ? 28 : 30 + 212 * t * t;
            row.data[k + 1] = edge ? 63 : 60 + 130 * t;
            row.data[k + 2] = edge ? 75 : 118 + 50 * Math.sin(t * 5);
            row.data[k + 3] = type === 'png' && z < -0.7 ? Math.round(210 + 46 * (z + 0.7)) : 255;
          }
          ctx.putImageData(row, 0, j);
        }
        return canvas.toDataURL('image/' + type, 0.92);
      },
      { width, type, variant },
    );
  }
  const image = (data, x = 0, y = 0, width = 1200) =>
    '<image x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    width +
    '" height="' +
    (width * 2) / 3 +
    '" xlink:href="' +
    data +
    '"/>';
  const jpg = await raster(8190, 'jpeg', 1);
  const png = await raster(4095, 'png', 0);
  save('06-terrain-8190-jpeg', image(jpg));
  save('07-alpha-4095-png', image(png));
  save(
    '08-mixed-atlas',
    image(jpg, 0, 0, 600) + image(await raster(3072, 'png', 3), 600, 400, 600) + islands(60, 50, 16),
  );
  save(
    '10-mixed-local',
    image(await raster(4095, 'jpeg', 1), 0, 0, 600) +
      image(await raster(2046, 'png', 3), 600, 400, 600) +
      islands(60, 50, 16),
  );
} finally {
  await browser.close();
}
