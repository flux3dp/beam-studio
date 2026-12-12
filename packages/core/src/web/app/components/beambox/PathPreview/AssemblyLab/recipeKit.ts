import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';
import {
  cutAttribute,
  kitAttribute,
  maxCuts,
  maxParts,
  maxRecordLength,
  partSignature,
  type RecipePage,
  validName,
  validPart,
} from '@core/helpers/generator/recipeKit';

import { finishes } from '../ObjectPreview/materials';
import type { Outline } from '../ObjectPreview/types';

import type { Source } from './types';

interface Page {
  canvasId: string;
  data: RecipePage;
  layer: SVGGElement;
}

interface Kit {
  layers: SVGGElement[];
  sources: Source[];
}

type ReadPath = (path: Element, layer: SVGGElement) => Promise<null | Outline>;

function readPage(layer: SVGGElement): null | RecipePage {
  const text = layer.getAttribute(kitAttribute);

  if (!text || text.length > maxRecordLength || layer.hasAttribute('data-box-kit')) return null;

  try {
    const data = JSON.parse(text) as RecipePage;

    if (
      data.v !== 1 ||
      typeof data.id !== 'string' ||
      !/^[\da-f-]{36}$/i.test(data.id) ||
      !validName(data.name) ||
      !Number.isInteger(data.page) ||
      !Number.isInteger(data.pages) ||
      data.pages < 1 ||
      data.pages > maxParts ||
      data.page < 0 ||
      data.page >= data.pages ||
      !Array.isArray(data.parts) ||
      !data.parts.length ||
      data.parts.length > maxParts ||
      !data.parts.every(validPart)
    ) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

// A temporary editor selection lifts its children out of the layer until deselection.
function sheetPaths(layer: SVGGElement) {
  const paths = Array.from(layer.children).filter((child) => !child.matches('title,desc,defs,filter,metadata'));
  const title = layer.querySelector('title')?.textContent;
  const group = layer.parentElement?.querySelector(':scope > [data-tempgroup="true"]');

  if (title && group) {
    for (const child of group.children) {
      if (child.getAttribute(ORIGINAL_LAYER_ATTR) === title) paths.push(child);
    }
  }

  return paths;
}

async function assemble(pages: Page[], read: ReadPath): Promise<Kit | null> {
  pages.sort((a, b) => a.data.page - b.data.page);

  const { id, name } = pages[0].data;

  if (
    pages.some(({ data }, i) => data.page !== i || data.pages !== pages.length || data.name !== name) ||
    pages.reduce((total, page) => total + page.data.parts.length, 0) > maxParts
  ) {
    return null;
  }

  const used = new Set<number>();
  const sources: Source[] = [];
  const key = pages[0].data.canvasId ? 'template/' + id : pages[0].canvasId + '/recipe/' + id;

  for (const { canvasId, data, layer } of pages) {
    const paths = new Map<string, Element>();

    for (const path of sheetPaths(layer)) {
      const ref = path.getAttribute(cutAttribute);

      if (data.canvasId && ref === 'scrap' && path.localName === 'path') continue;

      if (!ref || path.localName !== 'path' || paths.has(ref) || paths.size >= maxCuts) return null;

      paths.set(ref, path);
    }

    for (const part of data.parts) {
      const outlines: Outline[] = [];
      const pathIds: string[] = [];

      for (const index of part.cuts) {
        const path = paths.get('c' + index);

        if (!path || used.has(index)) return null;

        const outline = await read(path, layer);

        if (!outline) return null;

        if (path.id) pathIds.push(path.id);

        outlines.push(outline);
        used.add(index);
        paths.delete('c' + index);
      }

      try {
        if (partSignature(outlines, data.canvasId !== undefined) !== part.signature) return null;
      } catch {
        return null;
      }

      const { color = finishes.wood.color, opacity, thickness } = part;

      // Unpack in SVG coordinates before computing the local bounding box.
      // Rotating an asymmetric shape about its packed box would shift its joints.
      if (data.canvasId && part.packingAngle) {
        const c = Math.cos(part.packingAngle);
        const s = Math.sin(part.packingAngle);

        for (const outline of outlines) {
          const [a, b, x, y, tx, ty] = outline.matrix;

          outline.matrix = [
            a * c + b * s,
            b * c - a * s,
            x * c + y * s,
            y * c - x * s,
            tx * c + ty * s,
            ty * c - tx * s,
          ];
        }
      }

      sources.push({
        canvasId,
        group: false,
        id: key + '/' + part.cuts[0],
        kit: {
          id: key,
          layerKey: key + '/' + data.page,
          name,
          pathIds,
          pose: { position: part.position, rotation: part.rotation },
        },
        layers: [{ color, material: opacity === undefined ? 'wood' : 'acrylic', opacity, outlines, thickness }],
        name: part.name,
      });
    }

    if (paths.size) return null;
  }

  if ([...used].some((index) => index >= used.size)) return null;

  return { layers: pages.map(({ layer }) => layer), sources };
}

/** Only claim a complete kit. Rejected pages remain available for normal visible-art discovery. */
export async function readRecipeKits(layers: SVGGElement[], canvasIds: string[], read: ReadPath): Promise<Kit[]> {
  const grouped = new Map<string, Page[]>();

  for (const layer of layers) {
    const data = readPage(layer);

    if (!data) continue;

    const canvasId = layer.getAttribute('data-canvas-id') || canvasIds[0];

    if (!canvasIds.includes(canvasId) || (data.canvasId !== undefined && data.canvasId !== canvasId)) continue;

    const key = (data.canvasId ? 'template' : canvasId) + '/' + data.id;
    const pages = grouped.get(key) ?? [];

    pages.push({ canvasId, data, layer });
    grouped.set(key, pages);
  }

  const kits: Kit[] = [];

  for (const pages of grouped.values()) {
    if (pages.every(({ layer }) => layer.getAttribute('display') === 'none')) continue;

    const kit = await assemble(pages, read);

    if (kit) kits.push(kit);
  }

  return kits;
}
