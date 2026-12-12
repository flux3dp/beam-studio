// The browser decodes each divider part as an image. Never insert foreign markup into the page.
// Measure the largest difference over named parts, including any that only one engine produced.
export async function inspect(outputs) {
  const svgElements = 'path,rect,circle,ellipse,line,polyline,polygon,use,text,image';
  const defs = 'defs,clipPath,mask,pattern,marker,symbol';
  const byName = new Map();

  // Compare isolated open/closed strokes at matching fractions of path length.
  // Avoid compound paths and differing command origins where this correspondence
  // cannot be inferred reliably. Keep complex files out of this sampling step.
  function sampleStroke(el) {
    if (el.localName !== 'path' || !el.hasAttribute('stroke') || el.getAttribute('stroke') === 'none') return;
    const d = el.getAttribute('d') ?? '';
    if (d.length > 4096 || d.match(/[mM]/g)?.length !== 1 || el.parentElement.localName !== 'svg') return;
    const matrix = el.transform.baseVal.consolidate()?.matrix;
    const length = el.getTotalLength();
    if (!length) return;
    const points = [];
    for (let i = 0; i <= 32; i++) {
      const raw = el.getPointAtLength((length * i) / 32);
      const p = matrix ? raw.matrixTransform(matrix) : raw;
      points.push([p.x, p.y]);
    }
    return points;
  }

  function strokeDifference(a, b) {
    if (!a?.length || a.length !== b?.length) return;
    const offsets = [];
    for (const [i, points] of a.entries()) {
      if (!points || !b[i]) continue;
      for (const [j, [x, y]] of points.entries()) {
        const [u, v] = b[i][j];
        offsets.push(Math.hypot(x - u, y - v));
      }
    }
    if (offsets.length) return { points: offsets.length, max: Math.max(...offsets) };
  }

  async function read({ xml, png, offset }) {
    let summary;
    let samples;
    if (xml !== undefined) {
      const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
      const root = doc.documentElement;
      if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('Malformed SVG part');
      const elements = [...root.querySelectorAll(svgElements)].filter((el) => !el.closest(defs));
      if (elements.length <= 32) samples = elements.map(sampleStroke);
      const width = Number(root.getAttribute('width'));
      const height = Number(root.getAttribute('height'));
      if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw new Error('Invalid part size');
      summary = {
        width,
        height,
        viewBox: root
          .getAttribute('viewBox')
          ?.trim()
          .split(/[\s,]+/)
          .map(Number),
        shapes: elements.length,
        dashes: elements.filter((el) => el.hasAttribute('stroke-dasharray')).length,
        gradients: root.querySelectorAll('linearGradient,radialGradient').length,
        uses: elements.filter((el) => el.localName === 'use').length,
      };
    }
    const image = new Image();
    image.src = png ? 'data:image/png;base64,' + png : URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
    try {
      await image.decode();
      summary ??= { width: image.naturalWidth, height: image.naturalHeight, offset };
      return { summary, image, samples };
    } finally {
      if (!png) URL.revokeObjectURL(image.src);
    }
  }

  // Align top-left at the canvas origin. The scale is shared between engines, so a
  // page-size difference cannot disappear by independently fitting each result.
  function render(part, width, height, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (part) context.drawImage(part.image, 0, 0, part.summary.width * scale, part.summary.height * scale);
    const rgba = context.getImageData(0, 0, width, height).data;
    let left = width,
      top = height,
      right = -1,
      bottom = -1;
    for (let i = 3; i < rgba.length; i += 4) {
      if (!rgba[i]) continue;
      const x = (i >> 2) % width;
      const y = Math.floor((i >> 2) / width);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
    if (part) part.summary.bounds = right < 0 ? null : [left, top, right + 1, bottom + 1].map((n) => n / scale);
    return rgba;
  }

  // L-infinity on premultiplied channels per pixel, divided by union alpha mass.
  // Transparent background does not dilute changes to small or thin shapes.
  function difference(a, b) {
    let total = 0,
      changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      const aa = a[i + 3],
        bb = b[i + 3];
      if (!(aa || bb)) continue;
      total += Math.max(aa, bb);
      let delta = Math.abs(aa - bb);
      for (let k = i; k < i + 3; k++) delta = Math.max(delta, Math.abs(a[k] * aa - b[k] * bb) / 255);
      changed += delta;
    }
    return total ? changed / total : 0;
  }

  for (const [key, items] of Object.entries(outputs)) {
    for (const item of items) {
      if (!byName.has(item.name)) byName.set(item.name, {});
      byName.get(item.name)[key] = item;
    }
  }

  const comparison = [];
  for (const [name, items] of byName) {
    const ghost = items.ghost && (await read(items.ghost));
    const candidate = items.candidate && (await read(items.candidate));
    const width = Math.max(ghost?.summary.width || 0, candidate?.summary.width || 0);
    const height = Math.max(ghost?.summary.height || 0, candidate?.summary.height || 0);
    const scale = 640 / Math.max(width, height);
    const w = Math.max(1, Math.ceil(width * scale)),
      h = Math.max(1, Math.ceil(height * scale));
    const first = render(ghost, w, h, scale);
    const second = outputs.candidate && render(candidate, w, h, scale);
    comparison.push({
      name,
      ghost: ghost?.summary,
      candidate: candidate?.summary,
      strokes: strokeDifference(ghost?.samples, candidate?.samples),
      difference: second && difference(first, second),
    });
  }
  return comparison;
}
