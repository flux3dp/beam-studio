import NS from '@core/app/constants/namespaces';

import { stripActivity } from './staticArtwork';

type ReadLocal = (href: string, maxBytes: number) => Promise<Uint8Array<ArrayBuffer>>;

const maxBytes = 24 * 1024 * 1024;
const maxPixels = 52 * 1024 * 1024;

async function download(href: string, signal: AbortSignal, limit = maxBytes) {
  const url = new URL(href);

  if (url.username || url.password) throw new Error('Image credentials');

  const response = await fetch(url, {
    credentials: 'omit',
    mode: 'cors',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  });

  if (!response.ok || !response.body || Number(response.headers.get('Content-Length')) > limit) {
    throw new Error('Image unavailable');
  }

  return readLimited(response.body, limit);
}

async function readLimited(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const chunks: Array<Uint8Array<ArrayBuffer>> = [];
  let size = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > limit) throw new Error('Image size');

      chunks.push(new Uint8Array(value));
    }
  } finally {
    await reader.cancel();
  }

  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

// Decode before passing the result to the worker so a broken resource cannot
// invalidate the entire drawing. SVG images run in the browser's inert image decoder.
async function embed(bytes: Uint8Array<ArrayBuffer>) {
  if (!bytes.length || bytes.length > maxBytes) throw new Error('Image size');

  const head = new TextDecoder().decode(bytes.subarray(0, 4096)).trimStart();
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  let blob = new Blob([bytes], { type: jpeg ? 'image/jpeg' : 'image/png' });

  if (head.startsWith('<')) {
    const xml = new TextDecoder().decode(bytes);

    if (/<!ENTITY/i.test(xml)) throw new Error('Unsupported XML declaration');

    const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');

    if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('Invalid image');

    stripActivity(doc);
    blob = new Blob([new XMLSerializer().serializeToString(doc.documentElement)], { type: 'image/svg+xml' });
  }

  const url = URL.createObjectURL(blob);

  try {
    const image = new Image();

    image.src = url;
    await image.decode();

    const { naturalHeight: height, naturalWidth: width } = image;

    if (!height || !width || width > 16384 || height > 16384 || width * height > maxPixels) {
      throw new Error('Image dimensions');
    }

    if (png || jpeg) return { pixels: width * height, url: await dataUrl(blob) };

    const canvas = document.createElement('canvas');

    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);

    const encoded = canvas.toDataURL('image/png');

    if (!encoded.startsWith('data:image/png;base64,')) throw new Error('Image conversion');

    return { pixels: width * height, url: encoded };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Resolve inherited xml:base from the outermost element. A relative base
// stays relative to the selected file, never to the editor's own URL.
function imageHref(image: Element, href: string) {
  const bases: string[] = [];

  for (let parent: Element | null = image; parent; parent = parent.parentElement) {
    const base = parent.getAttributeNS(NS.XML, 'base')?.trim();

    if (base) bases.push(base);
  }

  let base = '';

  for (const part of [...bases.reverse(), href]) {
    if (/^[a-z][\w+.-]*:/i.test(part)) base = part;
    else if (/^(?:https?|file):/i.test(base)) base = new URL(part, base).href;
    else if (/^[\\/]/.test(part)) base = part;
    else base = base.slice(0, base.lastIndexOf('/') + 1) + part;

    if (base.length > 4096) throw new Error('Image URL');
  }

  return base;
}

// Show the path, never request credentials, query parameters or inline data.
const displayPath = (href: string) => {
  if (!href || /^(?:javascript|data|blob):/i.test(href)) return '';

  try {
    const url = new URL(href.startsWith('//') ? 'https:' + href : href);

    return (url.protocol === 'file:' ? url.pathname : url.origin + url.pathname).slice(0, 1024);
  } catch {
    return href.split(/[?#]/)[0].slice(0, 1024);
  }
};

interface ResolvedArtwork {
  missing?: string[];
  references?: string[];
  skipped: number;
  source: string;
}

export async function resolveLinkedImages(source: string, readLocal?: ReadLocal): Promise<ResolvedArtwork> {
  if (
    !/<(?:[\w.-]+:)?(?:image|feImage|use|tref|textPath|linearGradient|radialGradient|pattern)\b|@import/i.test(source)
  ) {
    return { skipped: 0, source };
  }

  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
  const images = Array.from(doc.querySelectorAll('image, feImage')).filter((node) => node.namespaceURI === NS.SVG);
  const links = new Map<string, Element[]>();
  let expansion = 32 * 1024 * 1024 - source.length;
  let expanded = false;

  for (const image of images) {
    let href = (image.getAttribute('href') ?? image.getAttributeNS(NS.XLINK, 'href') ?? '').trim();

    // Some exporters embed SVGZ as image/svg+xml. Bound decompression and
    // pass the result through the same inert image decoder as linked SVGs.
    if (/^data:image\/svg\+xml;base64,H4s/i.test(href) && typeof DecompressionStream !== 'undefined' && expansion > 0) {
      try {
        const raw = atob(href.slice(href.indexOf(',') + 1));
        const bytes = new Uint8Array(raw.length);

        for (let j = 0; j < raw.length; j++) bytes[j] = raw.charCodeAt(j);

        const xml = await readLimited(
          new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
          Math.min(maxBytes, expansion),
        );

        expansion -= xml.length;

        const result = await embed(xml);

        if (result.url.length <= expansion) {
          expansion -= result.url.length;
          image.removeAttribute('href');
          image.setAttributeNS(NS.XLINK, 'xlink:href', result.url);
          expanded = true;
        }
      } catch {
        // Invalid embedded data must still be validated by the divider.
      }
    }

    if (/^data:/i.test(href) || (image.localName === 'feImage' && href.startsWith('#'))) continue;

    try {
      href = href && !href.startsWith('#') ? imageHref(image, href) : '';
    } catch {
      href = '';
    }

    const group = links.get(href) ?? [];

    group.push(image);
    links.set(href, group);
  }

  const placeholders = new Map<string, Element>();
  const references = new Set<string>();
  const failed = new Set<string>();
  const discard = (node: Element) => {
    const replacement = doc.createElementNS(NS.SVG, 'g');

    if (node.id) placeholders.set(node.id, replacement);

    node.replaceWith(replacement);
  };

  for (const use of doc.querySelectorAll('use, tref, textPath, linearGradient, radialGradient, pattern')) {
    const href = (use.getAttribute('href') ?? use.getAttributeNS(NS.XLINK, 'href'))?.trim();

    if (!href) continue;

    if (href.startsWith('#')) {
      if (use.localName === 'use' && !doc.getElementById(href.slice(1))) {
        references.add(href.slice(0, 1024));
        discard(use);
      }

      if (use.localName === 'tref') {
        const original = doc.getElementById(href.slice(1));

        if (original && !original.contains(use) && expansion > 0) {
          const value = original.textContent ?? '';

          expansion -= value.length;

          if (expansion >= 0) use.replaceWith(doc.createTextNode(value));
        }
      }

      continue;
    }

    references.add(displayPath(href) || '<' + use.localName + '>');

    if (use.localName === 'use') {
      discard(use);
    } else if (use.localName === 'textPath' || use.localName === 'tref') {
      use.remove();
    } else {
      use.removeAttribute('href');
      use.removeAttributeNS(NS.XLINK, 'href');
    }
  }

  const imports = source.includes('@import')
    ? Array.from(doc.querySelectorAll('style')).filter((style) => style.textContent?.includes('@import'))
    : [];

  if (!expanded && !links.size && !references.size && !imports.length && !source.includes('tref')) {
    return { skipped: 0, source };
  }

  let skipped = 0;
  let remaining = Math.min(expansion, 32 * 1024 * 1024 - new TextEncoder().encode(source).byteLength);
  let pixels = maxPixels;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  const entries = links.entries();
  const worker = async () => {
    for (const [href, nodes] of entries) {
      try {
        if (!href || href.length > 4096 || controller.signal.aborted || remaining <= 0 || pixels <= 0) {
          throw new Error('Image limit');
        }

        let bytes: Uint8Array<ArrayBuffer>;

        if (/^https?:\/\//i.test(href)) {
          bytes = await download(href, controller.signal);
        } else {
          if (!readLocal || /^(?!file:|[a-z]:[\\/])[a-z][\w+.-]*:/i.test(href)) throw new Error('No image base');

          bytes = await readLocal(href, maxBytes);
        }

        const image = await embed(bytes);
        const cost = image.url.length * nodes.length;

        if (remaining < cost || pixels < image.pixels * nodes.length) throw new Error('Image budget');

        remaining -= cost;
        pixels -= image.pixels * nodes.length;

        for (const node of nodes) {
          node.removeAttribute('href');
          node.setAttributeNS(NS.XLINK, 'xlink:href', image.url);
        }
      } catch {
        failed.add(href);
        for (const node of nodes) {
          if (node.localName === 'feImage') {
            // Keep downstream inputs connected. Dropping the primitive would
            // make the next filter operate on the original shape instead.
            const transparent = doc.createElementNS(NS.SVG, 'feFlood');
            const result = node.getAttribute('result');

            transparent.setAttribute('flood-opacity', '0');

            if (result) transparent.setAttribute('result', result);

            node.replaceWith(transparent);
          } else {
            discard(node);
          }

          skipped++;
        }
      }
    }
  };

  try {
    // Import plain, bounded CSS sheets into the detached cascade. Do not
    // install remote fonts, recursively import sheets or follow CSS URLs.
    let cssBudget = 256000;
    let sheets = 0;

    for (const block of imports) {
      const css = block.textContent ?? '';
      const rule = /@import\s+(?:url\(\s*)?["']?([^"'\s)]+)["']?\s*\)?\s*(?:screen|all)?\s*;/gi;
      let offset = 0;
      let result = '';

      for (const match of css.matchAll(rule)) {
        result += css.slice(offset, match.index);
        offset = match.index! + match[0].length;

        let href = match[1];

        try {
          href = imageHref(block, href);

          if (++sheets > 16 || cssBudget <= 0 || controller.signal.aborted || !/\.css(?:[?#]|$)/i.test(href)) {
            throw new Error('CSS limit');
          }

          const bytes = /^https?:\/\//i.test(href)
            ? await download(href, controller.signal, cssBudget)
            : await readLocal?.(href, cssBudget);

          if (!bytes?.length || bytes.length > cssBudget) throw new Error('Missing CSS');

          const body = new TextDecoder().decode(bytes);

          if (/@import|url\(\s*["']?(?!#)|<|\\/i.test(body)) throw new Error('Unsupported external CSS');

          cssBudget -= bytes.length;
          result += body;
        } catch {
          references.add(displayPath(href) || '@import');
        }
      }

      block.textContent = result + css.slice(offset);
    }
    await Promise.all([worker(), worker()]);
  } finally {
    clearTimeout(timeout);
  }

  // Defer ID assignment until all downloads finish. A broken duplicate
  // must never hide a valid image with the same ID (struct-image-12-b).
  const missingIds: string[] = [];

  for (const [id, group] of placeholders) {
    if (doc.getElementById(id)) continue;

    group.id = id;
    missingIds.push(id);
  }

  if (missingIds.length) {
    // Resolve chains in either document order without recursively following
    // document references. An image-only document can then be reported empty.
    const instances = new Map<string, Element[]>();

    for (const use of doc.getElementsByTagNameNS(NS.SVG, 'use')) {
      const target = use.getAttribute('href') ?? use.getAttributeNS(NS.XLINK, 'href');

      if (!target?.startsWith('#')) continue;

      const id = target.slice(1);
      const list = instances.get(id) ?? [];

      list.push(use);
      instances.set(id, list);
    }
    for (const id of missingIds) {
      const list = instances.get(id);

      if (!list) continue;

      instances.delete(id);
      for (const use of list) {
        const group = doc.createElementNS(NS.SVG, 'g');

        if (use.id) {
          group.id = use.id;
          missingIds.push(use.id);
        }

        use.replaceWith(group);
      }
    }
  }

  const missing = Array.from(links.keys())
    .filter((href) => failed.has(href))
    .map(displayPath)
    .filter(Boolean);

  return {
    missing,
    references: Array.from(references),
    skipped,
    source: new XMLSerializer().serializeToString(doc.documentElement),
  };
}
