import { divide } from './client';
import { flattenStyles } from './styles';
import { outlineText, type ResolveFont } from './text';

export type Parts = Record<string, Blob> & { bitmapOffset?: [number, number] };
type Result =
  | { empty?: true; engine: 'wasm'; parts: Parts; tracedText?: true }
  | { engine: 'fallback'; reason: string };

async function prepare(source: string, resolve: ResolveFont) {
  if (source.length > 12 * 1024 * 1024) throw new Error('input-size');

  if (!/<(?:style|text)\b|!important/i.test(source)) return { source, tracedText: false };

  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');

  if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('xml');

  await flattenStyles(doc);

  const tracedText = doc.querySelector('text') ? await outlineText(doc, resolve) : false;

  return { source: new XMLSerializer().serializeToString(doc.documentElement), tracedText };
}

const reserved = new Set(['bitmap', 'bitmapOffset', 'constructor', '__proto__', 'prototype']);

// Uint8Array.from(string, map) materializes an array of individual characters first.
// Keep older browsers on a single, fixed-size byte buffer too.
function decodePng(value: string): Uint8Array<ArrayBuffer> {
  const bytes = Uint8Array as typeof Uint8Array & { fromBase64?: (input: string) => Uint8Array<ArrayBuffer> };

  if (bytes.fromBase64) return bytes.fromBase64(value);

  const raw = atob(value);
  const output = new Uint8Array(raw.length);

  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);

  return output;
}

export async function preprocessSvg(source: string, byLayer: boolean, resolve: ResolveFont): Promise<Result> {
  try {
    const prepared = await prepare(source, resolve);
    const result = await divide(prepared.source, byLayer);

    if (result.ok === false) return { engine: 'fallback', reason: result.reason };

    if (![result.width, result.height].every((n) => Number.isFinite(n) && n > 0)) throw new Error('invalid-viewport');

    const parts: Parts = Object.create(null);

    // Swiftray allocates the root first. Ghost sends the unnamed root first,
    // but emits an explicitly named root after the groups when closing it.
    const [root, ...groups] = result.parts;
    const ordered = byLayer && root && root.name !== 'nolayer' ? [...groups, root] : result.parts;

    for (const { name, svg } of ordered) {
      if (!name || reserved.has(name) || name in parts || (!byLayer && name !== 'colors' && name !== 'strokes')) {
        throw new Error('invalid-layer-name');
      }

      if (!svg || typeof svg !== 'string') throw new Error('invalid-part');

      parts[name] = new Blob([svg], { type: 'image/svg+xml' });
    }

    if (result.bitmap) {
      const { offset, pngBase64 } = result.bitmap;

      if (offset.length !== 2 || !offset.every(Number.isFinite) || !pngBase64.startsWith('iVBORw0KGgo')) {
        throw new Error('invalid-bitmap');
      }

      parts.bitmap = new Blob([decodePng(pngBase64)], { type: 'image/png' });
      parts.bitmapOffset = offset;
    }

    if (!Object.keys(parts).length || !Number.isInteger(result.shapeCount) || result.shapeCount < 0) {
      throw new Error('invalid-parts');
    }

    if (!result.shapeCount && !result.bitmap) {
      // Only accept a verified blank source. A zero count for real artwork may
      // indicate lost content and must still use the complete compatibility path.
      const doc = new DOMParser().parseFromString(source, 'image/svg+xml');

      if (
        doc.documentElement.localName !== 'svg' ||
        doc.querySelector('parsererror,path,rect,circle,ellipse,polygon,polyline,line,text,use,image,foreignObject')
      ) {
        throw new Error('empty');
      }

      return { empty: true, engine: 'wasm', parts };
    }

    return prepared.tracedText ? { engine: 'wasm', parts, tracedText: true } : { engine: 'wasm', parts };
  } catch (error) {
    return { engine: 'fallback', reason: error instanceof Error ? error.message : 'engine-error' };
  }
}
