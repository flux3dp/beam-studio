import NS from '@core/app/constants/namespaces';
import { parseViewBox } from '@core/app/svgedit/operations/import/vectorImport/svgViewport';

const definitions = new Set([
  'clipPath',
  'defs',
  'desc',
  'filter',
  'linearGradient',
  'marker',
  'mask',
  'metadata',
  'pattern',
  'radialGradient',
  'symbol',
  'title',
]);
const paint = (value: string) => value.match(/^url\(\s*['"]?#([^\s"')]+)['"]?\s*\)/)?.[1];
const drawn = new Set(['circle', 'ellipse', 'image', 'line', 'path', 'polygon', 'polyline', 'rect', 'text', 'use']);

function length(raw: null | string, fallback: number) {
  if (!raw || raw === 'auto' || raw === '100%') return fallback;

  const parts = raw.trim().match(/^([.\d+e-]+)\s*(px|mm|cm|in|pt|pc|%)?$/i);
  const units: Record<string, number> = {
    '%': fallback / 100,
    cm: 72 / 2.54,
    in: 72,
    mm: 72 / 25.4,
    pc: 12,
    pt: 1,
    px: 1,
  };

  return parts ? Number(parts[1]) * units[parts[2]?.toLowerCase() ?? 'px'] : Number.NaN;
}

// Map a document-space PNG back through the worker's root viewport. Preserve
// the 72 dpi import convention, including aspect-ratio offsets and viewBox origins.
function frame(root: Element) {
  const view = parseViewBox(root.getAttribute('viewBox'));
  const width = length(root.getAttribute('width'), view?.[2] ?? 0);
  const height = length(root.getAttribute('height'), view?.[3] ?? 0);
  const [x, y, w, h] = view ?? [0, 0, width, height];
  const [fit, mode] = (root.getAttribute('preserveAspectRatio') ?? 'xMidYMid').trim().split(/\s+/);
  const ratio =
    root.id === 'svgcontent' && root.hasAttribute('data-workarea') && width === w && height === h ? 1 : 254 / 72;
  const pw = Math.ceil(width * ratio);
  const ph = Math.ceil(height * ratio);

  if (!(pw > 0 && ph > 0) || mode === 'slice') throw new Error('viewport');

  if (pw > 16384 || ph > 16384 || pw * ph > 16 * 1024 * 1024) throw new Error('effect-size');

  const scale = Math.min(width / w, height / h);
  const vw = fit === 'none' ? w : width / scale;
  const vh = fit === 'none' ? h : height / scale;
  const dx = fit.includes('xMax') ? 1 : fit.includes('xMid') ? 0.5 : 0;
  const dy = fit.includes('YMax') ? 1 : fit.includes('YMid') ? 0.5 : 0;

  return { height: vh, ph, pw, width: vw, x: x - (vw - w) * dx, y: y - (vh - h) * dy };
}

async function render(scene: Element, root: Element) {
  const { height, ph, pw, width, x, y } = frame(root);

  scene.setAttribute('width', String(pw));
  scene.setAttribute('height', String(ph));
  scene.setAttribute('viewBox', [x, y, width, height].join(' '));
  scene.setAttribute('preserveAspectRatio', 'none');

  const xml = new XMLSerializer().serializeToString(scene);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));

  try {
    const image = new Image();

    image.src = url;
    await image.decode();

    const canvas = document.createElement('canvas');

    canvas.width = pw;
    canvas.height = ph;

    const context = canvas.getContext('2d');

    if (!context) throw new Error('effect-canvas');

    context.drawImage(image, 0, 0);

    // Trim transparent margins so editor selection and automatic placement
    // use the actual painted bounds instead of the full artboard.
    const pixels = context.getImageData(0, 0, pw, ph).data;
    let left = pw,
      top = ph,
      right = -1,
      bottom = -1;

    for (let row = 0; row < ph; row++) {
      for (let col = 0; col < pw; col++) {
        if (!pixels[4 * (row * pw + col) + 3]) continue;

        left = Math.min(col, left);
        top = Math.min(row, top);
        right = Math.max(col, right);
        bottom = row;
      }
    }

    if (right < left) throw new Error('effect-empty');

    const crop = context.getImageData(left, top, right - left + 1, bottom - top + 1);

    canvas.width = crop.width;
    canvas.height = crop.height;
    context.putImageData(crop, 0, 0);

    const data = canvas.toDataURL('image/png');

    if (!data.startsWith('data:image/png;base64,') || data.length > 32 * 1024 * 1024) throw new Error('effect-size');

    const placed = root.ownerDocument.createElementNS(NS.SVG, 'image');

    placed.setAttribute('x', String(x + (left * width) / pw));
    placed.setAttribute('y', String(y + (top * height) / ph));
    placed.setAttribute('width', String((crop.width * width) / pw));
    placed.setAttribute('height', String((crop.height * height) / ph));
    placed.setAttribute('preserveAspectRatio', 'none');
    placed.setAttributeNS(NS.XLINK, 'xlink:href', data);
    root.appendChild(placed);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// An offset, blur or displacement cannot add ink to a transparent input.
// Track named inputs so a separate SourceGraphic branch still gets rendered.
function transparentFilter(filter: Element) {
  const transparent = new Set<string>();
  let previous = false;

  for (const primitive of filter.children) {
    const source = primitive.getAttribute('in');
    const input: boolean = source ? transparent.has(source) : previous;
    const output = primitive.getAttribute('result');

    previous =
      primitive.localName === 'feFlood'
        ? primitive.getAttribute('flood-opacity') === '0'
        : input &&
          ['feDisplacementMap', 'feGaussianBlur', 'feMorphology', 'feOffset', 'feTile'].includes(primitive.localName);

    if (output) {
      if (previous) transparent.add(output);
      else transparent.delete(output);
    }
  }

  return previous;
}

// Isolate just the unsupported paint on a detached copy. The remaining XML
// continues through normal text placement, color separation and WASM division.
export async function rasterEffects(doc: Document) {
  if (!doc.querySelector('pattern,[mask],[filter],[marker-start],[marker-mid],[marker-end],[marker],image')) {
    return false;
  }

  const root = doc.documentElement;

  // Empty paint servers can result from skipping inaccessible images. A
  // transparent image-only filter must not expose its underlying solid shape.
  const transparent = new Set<Element>(Array.from(doc.querySelectorAll('filter')).filter(transparentFilter));

  for (const node of doc.querySelectorAll('[filter]')) {
    const filter = doc.getElementById(paint(node.getAttribute('filter') ?? '') ?? '');
    const first = filter?.firstElementChild;

    if (filter?.localName !== 'filter' || first?.localName !== 'feFlood') continue;

    if (transparent.has(filter)) {
      node.removeAttribute('filter');
      node.setAttribute('display', 'none');
    } else if (
      node.localName === 'g' &&
      !node.childElementCount &&
      filter.getAttribute('filterUnits') === 'userSpaceOnUse' &&
      filter.querySelector('feTile')
    ) {
      // Chromium skips a filter on a group with no bounds. Establish its
      // explicit user-space region without supplying any SourceGraphic ink.
      const region = doc.createElementNS(NS.SVG, 'rect');

      for (const attr of ['x', 'y', 'width', 'height']) {
        const value = filter.getAttribute(attr);

        if (value) region.setAttribute(attr, value);
      }
      region.setAttribute('fill-opacity', '0');
      node.appendChild(region);
    }
  }

  const selected = new Set<Element>();
  const hasPatterns = Boolean(doc.querySelector('pattern'));
  const patterned = (s: string) => hasPatterns && doc.getElementById(paint(s) ?? '')?.localName === 'pattern';
  const complexMasks = new Set<Element>(
    Array.from(doc.querySelectorAll('mask')).filter((node) =>
      node.querySelector('text,defs,[stroke]:not([stroke="none"])'),
    ),
  );
  const cache = new Map<Element, boolean>();
  const split = new Map<Element, string>();
  const hasEffect = (el: Element) =>
    ['filter', 'marker-start', 'marker-mid', 'marker-end', 'marker'].some((key) => {
      const value = el.getAttribute(key);

      if (key === 'filter' && value) {
        const filter = doc.getElementById(paint(value) ?? '');
        const first = filter?.firstElementChild;

        if (
          filter?.childElementCount === 1 &&
          filter.getAttribute('primitiveUnits') !== 'objectBoundingBox' &&
          first?.localName === 'feOffset' &&
          (first.getAttribute('in') ?? 'SourceGraphic') === 'SourceGraphic'
        ) {
          return false;
        }

        if (el.getAttribute('data-shading') === 'true' && filter?.id.startsWith('filter#')) return false;
      }

      return value && value !== 'none';
    });

  if (hasEffect(root)) throw new Error('effect-root');

  let visited = 0;
  const visit = (el: Element, fill: string, stroke: string, depth: number): boolean => {
    if (depth > 80 || ++visited > 60000) throw new Error('range');

    if (definitions.has(el.localName)) return false;

    const f = el.getAttribute('fill') ?? fill;
    const s = el.getAttribute('stroke') ?? stroke;
    const fillPattern = patterned(f);
    const strokePattern = patterned(s);
    const shape = drawn.has(el.localName);
    const filter = hasEffect(el);
    const composite = Boolean(
      el.getAttribute('clip-path') || el.getAttribute('mask') || Number(el.getAttribute('opacity') ?? 1) !== 1,
    );
    const image = el.localName === 'image';
    const instance = el.localName === 'use' && (el.getAttribute('href') ?? el.getAttributeNS(NS.XLINK, 'href'));
    const target = instance && instance.startsWith('#') ? doc.getElementById(instance.slice(1)) : null;
    const mask = el.getAttribute('mask');
    const maskTarget = mask ? doc.getElementById(paint(mask) ?? '') : null;
    const complexMask = maskTarget && complexMasks.has(maskTarget);

    if (target && !cache.has(target)) {
      cache.set(
        target,
        Boolean(
          hasEffect(target) ||
            patterned(target.getAttribute('fill') ?? '') ||
            patterned(target.getAttribute('stroke') ?? '') ||
            Boolean(target.querySelector('[filter]')) ||
            (hasPatterns && Boolean(target.querySelector('[fill*="url("], [stroke*="url("]'))),
        ),
      );
    }

    const instanceEffect = target && cache.get(target);

    if (filter || complexMask || instanceEffect || (shape && (fillPattern || strokePattern)) || (image && composite)) {
      selected.add(el);

      if (
        !filter &&
        !instanceEffect &&
        !composite &&
        el.localName !== 'use' &&
        el.localName !== 'text' &&
        fillPattern !== strokePattern
      ) {
        const keep = fillPattern ? s : f;

        if (keep !== 'none') split.set(el, fillPattern ? 'fill' : 'stroke');
      }

      return true;
    }

    let painted = false;

    if (!shape) for (const child of el.children) painted = visit(child, f, s, depth + 1) || painted;

    if (composite && (painted || (!shape && el.querySelector('image')))) {
      selected.add(el);

      return true;
    }

    return painted;
  };

  visit(root, 'black', 'none', 0);

  if (!selected.size) return false;

  if (
    doc.querySelector('[in="BackgroundImage"],[in2="BackgroundImage"],[in="BackgroundAlpha"],[in2="BackgroundAlpha"]')
  ) {
    throw new Error('effect-backdrop');
  }

  if (selected.has(root) || doc.querySelector('script,foreignObject,animate,set')) throw new Error('effect-context');

  if (doc.querySelectorAll('*').length > 60000 || doc.querySelectorAll('filter > *').length > 512) {
    throw new Error('effect-size');
  }

  const scene = root.cloneNode(true) as Element;
  const separate = (live: Element, copy: Element) => {
    const originals = Array.from(live.children);
    const copies = Array.from(copy.children);

    for (const [index, child] of originals.entries()) {
      if (definitions.has(child.localName)) continue;

      const other = copies[index];

      if (selected.has(child)) {
        const keep = split.get(child);

        if (keep) {
          other.setAttribute(keep === 'fill' ? 'stroke' : 'fill', 'none');
          child.setAttribute(keep, 'none');
        } else {
          child.remove();
        }
      } else if (drawn.has(child.localName)) {
        // Retain geometry as a definition for a possible use in the raster pass.
        const defs = doc.createElementNS(NS.SVG, 'defs');

        other.replaceWith(defs);
        defs.appendChild(other);
      } else {
        separate(child, other);
      }
    }
  };

  separate(root, scene);
  await render(scene, root);

  return true;
}
