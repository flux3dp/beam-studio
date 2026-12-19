import NS from '@core/app/constants/namespaces';

import { stripActivity } from './staticArtwork';
import { normalizeReferences } from './svgReferences';
import { normalizeViewport } from './svgViewport';

const knownPrefixes = {
  inkscape: NS.INKSCAPE,
  serif: 'http://www.serif.com/',
  sodipodi: 'http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd',
  xlink: NS.XLINK,
};

// A single stroke-only text run can carry its opacity on the stroke. Cairo otherwise
// creates an opacity mask and a page-sized clip around the outlined glyphs, blocking
// disassembly. Keep compositing intact for inherited paints, effects and multiple runs.
function normalizeTextStrokeOpacity(root: Element): boolean {
  const composite =
    'style, use, [stroke-opacity], [style*="stroke-opacity" i], [filter], [mask], [marker-start], [marker-mid], [marker-end]';

  if (root.matches(composite) || root.querySelector(composite)) return false;

  let changed = false;

  for (const text of root.querySelectorAll<SVGTextElement>('text[style]')) {
    const { fill, opacity, stroke } = text.style;

    if (fill !== 'none' || !stroke || stroke === 'none' || !(Number(opacity) > 0 && Number(opacity) < 1)) continue;

    const child = text.firstElementChild;

    if (
      child &&
      (text.children.length !== 1 ||
        child.localName !== 'tspan' ||
        child.children.length ||
        [...text.childNodes].some((node) => node !== child && node.textContent?.trim()) ||
        [...child.attributes].some(({ localName }) => /^(?:fill|stroke|opacity|filter|mask|class)$/.test(localName)) ||
        /(?:fill|stroke(?!-width)|opacity|filter|mask|marker)/i.test(child.getAttribute('style') ?? ''))
    ) {
      continue;
    }

    const style = text.getAttribute('style')!;

    if (
      /filter|mask|marker|mix-blend-mode|paint-order/i.test(style) ||
      text.hasAttribute('opacity') ||
      style.match(/(?:^|;)\s*opacity\s*:/gi)?.length !== 1
    ) {
      continue;
    }

    const normalized = style.replace(/(^|;)(\s*)opacity(\s*:\s*0?\.\d+\s*)(?=;|$)/i, '$1$2stroke-opacity$3');

    if (normalized !== style) {
      text.setAttribute('style', normalized);
      changed = true;
    }
  }

  return changed;
}

const readXml = async (file: Blob) => {
  const text = await file.text();
  const declared = text.slice(0, 256).match(/^\s*<\?xml\s+[^?]*\bencoding\s*=\s*["']([^"']+)["']/i)?.[1];

  if (text.slice(0, 16).includes('\0') || (declared && !/^utf-?8$/i.test(declared))) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let encoding = declared;

    if (bytes[0] === 0xfe || bytes[0] === 0) encoding = 'utf-16be';

    if (bytes[0] === 0xff || bytes[1] === 0) encoding = 'utf-16le';

    return { changed: true, text: new TextDecoder(encoding, { fatal: true }).decode(bytes) };
  }

  return { changed: false, text };
};

// Chromium can put its XHTML error report inside a partial SVG. Other parsers
// return an error document at the root. A foreign metadata field is neither.
function invalidXml(doc: Document) {
  return doc.documentElement.localName !== 'svg' || doc.getElementsByTagNameNS(NS.HTML, 'parsererror').length > 0;
}

function repairRoot(text: string): string {
  // Avoid rewriting an example tag in a comment or processing instruction.
  const tags = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<svg(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/g;

  for (const { 0: tag, index } of text.matchAll(tags)) {
    if (!tag.startsWith('<svg')) continue;

    const declarations: string[] = [];
    const attrs = tag.replace(/"[^"]*"|'[^']*'/g, '');

    if (!/\sxmlns\s*=/.test(attrs)) declarations.push('xmlns="' + NS.SVG + '"');

    for (const [prefix, uri] of Object.entries(knownPrefixes)) {
      if (text.includes(prefix + ':') && !attrs.includes('xmlns:' + prefix)) {
        declarations.push('xmlns:' + prefix + '="' + uri + '"');
      }
    }

    if (!declarations.length) break;

    return text.slice(0, index + 4) + ' ' + declarations.join(' ') + text.slice(index + 4);
  }

  return text;
}

export async function prepareSvg(file: Blob): Promise<{ doc: Document; normalized?: string }> {
  const input = await readXml(file);
  const text = input.text.trimStart();

  // Illustrator's DTD can contain literal namespace and style aliases. Never resolve external
  // entities, parameter entities or nested declarations when preparing an upload.
  // Without a document type, declaration-like text can only be data in valid XML.
  if (
    text.includes('<!DOCTYPE') &&
    /<!ENTITY\s+(?:%|[^\s]+\s+(?:SYSTEM|PUBLIC|["'][^"']*(?:&[\w.-]+;|%[\w.-]+;)))/i.test(text)
  ) {
    throw new Error('Unsupported XML entity');
  }

  const parser = new DOMParser();
  const parse = (xml: string) => parser.parseFromString(xml, 'image/svg+xml');
  let doc = parse(text);
  let changed = input.changed || text !== input.text || Boolean(doc.doctype);

  // Only fix missing declarations. Other malformed XML must still fail the strict second parse.
  if (!doc.documentElement.namespaceURI || invalidXml(doc)) {
    const repaired = repairRoot(text);

    doc = parse(repaired);
    changed = true;
  }

  const root = doc.documentElement;

  if (root.namespaceURI !== NS.SVG || invalidXml(doc)) {
    throw new Error('Invalid SVG document');
  }

  // Skip the additional walk for dense static maps.
  if (
    /<(?:[\w.-]+:)?(?:script|handler|listener|animate\w*|set|discard|mpath|a)\b|\s(?:[\w.-]+:)?on[\w-]+\s*=|xml-events|<\?(?!xml\s)/i.test(
      text,
    )
  ) {
    changed = stripActivity(doc) || changed;
  }

  changed = normalizeViewport(root) || changed;
  changed = normalizeReferences(doc) || changed;

  if (text.includes('<text') && text.includes('opacity')) changed = normalizeTextStrokeOpacity(root) || changed;

  // Serializing just the root drops the DTD and stale encoding declarations after decoding.
  return changed ? { doc, normalized: new XMLSerializer().serializeToString(root) } : { doc };
}
