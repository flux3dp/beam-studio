import { divide, type VectorMode } from './client';
import { type TextPlacement, validPlacement } from './editableText';
import { rasterEffects } from './rasterEffects';
import { normalizeStaticStyles } from './staticStyles';
import { flattenStyles } from './styles';
import { outlineText, type ResolveFont } from './text';

export type SvgPart = Blob & { grouped?: true; layerOrder?: number; texts?: TextPlacement[] };
export type Parts = Record<string, SvgPart> & { bitmapOffset?: [number, number] };
type Result =
  | {
      empty?: true;
      engine: 'wasm';
      estimatedViewport?: true;
      incompleteGeometry?: true;
      parts: Parts;
      rasterized?: true;
      tracedText?: true;
    }
  | { engine: 'fallback'; reason: string };

async function prepare(source: string, resolve: ResolveFont, editable: boolean, local2D: boolean) {
  // Cheap UTF-16 lower bound before parsing styles. The worker checks the
  // exact UTF-8 byte length again after normalization and text outlining.
  if (source.length > 32 * 1024 * 1024) throw new Error('input-size');

  const relativeLengths = local2D && /[0-9](?:em|ex)["']/i.test(source);

  if (
    !relativeLengths &&
    !/<(?:[\w.-]+:)?(?:style|text)\b|!important|(?:animation|transition|cursor)\s*[-:]/i.test(source) &&
    !(
      local2D &&
      /<(?:[\w.-]+:)?(?:pattern|filter|switch|marker|view|font|linearGradient|radialGradient)\b|\b(?:pathLength|filter|marker|systemLanguage|requiredFeatures|clip-path|mask|opacity|var)\s*[:=(]/i.test(
        source,
      )
    )
  ) {
    return { rasterized: false, source, tracedText: false };
  }

  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');

  if (doc.documentElement.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('xml');

  await flattenStyles(doc);

  if (local2D) normalizeStaticStyles(doc, relativeLengths);

  const rasterized = local2D && (await rasterEffects(doc));

  const tracedText = doc.querySelector('text') ? await outlineText(doc, resolve, editable) : false;

  return { rasterized, source: new XMLSerializer().serializeToString(doc.documentElement), tracedText };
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

// A zero count can also mean lost artwork. Only report a blank document
// after checking the original markup, before any text or style rewrites.
function isBlank(source: string) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml');

  return (
    doc.documentElement.localName === 'svg' &&
    !doc.querySelector('parsererror,path,rect,circle,ellipse,polygon,polyline,line,text,use,image,foreignObject')
  );
}

export async function preprocessSvg(
  source: string,
  byLayer: boolean,
  resolve: ResolveFont,
  editable = false,
  mode: VectorMode = 'plain',
): Promise<Result> {
  try {
    let prepared = await prepare(source, resolve, editable, editable);
    const vectorMode = byLayer ? 'plain' : mode;
    let result = await divide(prepared.source, byLayer, editable, vectorMode);

    if (editable && result.ok === false && result.reason === 'text-composition') {
      // A use instance may add a clip that the source label cannot see.
      // Retry locally with outlines, retaining CSS and isolated bitmap effects.
      prepared = await prepare(source, resolve, false, true);
      editable = false;
      result = await divide(prepared.source, byLayer, false, vectorMode);
    }

    if (result.ok === false) {
      // A percentage-only document without a viewBox has no intrinsic size.
      // With no artwork, there is nothing to measure or upload.
      if (result.reason === 'viewport' && isBlank(source)) return { empty: true, engine: 'wasm', parts: {} };

      return { engine: 'fallback', reason: result.reason };
    }

    if (![result.width, result.height].every((n) => Number.isFinite(n) && n > 0)) throw new Error('invalid-viewport');

    const parts: Parts = Object.create(null);

    // Swiftray allocates the root first. Ghost sends the unnamed root first,
    // but emits an explicitly named root after the groups when closing it.
    const [root, ...groups] = result.parts;
    const ordered = byLayer && root && root.name !== 'nolayer' ? [...groups, root] : result.parts;

    for (const [index, { name, svg, texts }] of ordered.entries()) {
      if (!name || reserved.has(name) || name in parts || (!byLayer && name !== 'colors' && name !== 'strokes')) {
        throw new Error('invalid-layer-name');
      }

      if (!svg || typeof svg !== 'string') throw new Error('invalid-part');

      const part: SvgPart = new Blob([svg], { type: 'image/svg+xml' });

      // Object.keys orders integer-like names numerically, regardless of insertion order.
      if (byLayer) part.layerOrder = index;

      if (texts !== undefined) {
        if (!editable || !Array.isArray(texts) || texts.length > 4096 || !texts.every(validPlacement)) {
          throw new Error('invalid-text');
        }

        part.texts = texts;
      }

      // Transport metadata is trusted only on locally produced parts, never on an uploaded SVG.
      if (
        vectorMode === 'grouped' &&
        (svg.includes('data-source-groups=') || texts?.some((text) => text.sourceGroups))
      ) {
        part.grouped = true;
      }

      parts[name] = part;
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
      if (result.incompleteGeometry) return { empty: true, engine: 'wasm', incompleteGeometry: true, parts };

      if (!isBlank(source)) throw new Error('empty');

      return { empty: true, engine: 'wasm', parts };
    }

    return {
      engine: 'wasm',
      parts,
      ...(result.incompleteGeometry && { incompleteGeometry: true as const }),
      ...(result.estimatedViewport && { estimatedViewport: true as const }),
      ...(prepared.tracedText && { tracedText: true as const }),
      ...(prepared.rasterized && { rasterized: true as const }),
    };
  } catch (error) {
    return { engine: 'fallback', reason: error instanceof Error ? error.message : 'engine-error' };
  }
}
