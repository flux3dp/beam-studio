import { SVGPathData as SVG } from 'svg-pathdata';

import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';
import {
  cutAttribute,
  kitAttribute,
  marksAttribute,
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
import { hasPreviewPower } from '../previewLayer';

import type { Source, SurfaceArt } from './types';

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
      (data.viewDirection !== undefined &&
        (!Array.isArray(data.viewDirection) ||
          data.viewDirection.length !== 3 ||
          !data.viewDirection.every(Number.isFinite) ||
          Math.hypot(...data.viewDirection) < 0.001 ||
          Math.hypot(...data.viewDirection) > 100)) ||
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

// Retain only vector marks in the same original bed coordinates as the cuts.
// Instances on a sheet share this object and one GPU texture.
function surfaceArt(layer: SVGGElement, canvasId: string, first: string, binding?: string): SurfaceArt | undefined {
  const root = layer.parentElement;
  const view = root?.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
  const width = view?.[2] || Number(root?.getAttribute('width'));
  const height = view?.[3] || Number(root?.getAttribute('height'));

  if (!root || !(width > 0 && height > 0 && Number.isFinite(width + height))) return;

  const paths: SurfaceArt['paths'] = [];
  let bytes = 0;

  for (const sibling of root.children) {
    if (
      (sibling.getAttribute('data-canvas-id') || first) !== canvasId ||
      !hasPreviewPower(sibling) ||
      sibling.matches('[transform],[data-repeat="0"]') ||
      (binding ? sibling.getAttribute(marksAttribute) !== binding : sibling.getAttribute('display') === 'none')
    ) {
      continue;
    }

    const title = sibling.querySelector('title')?.textContent?.split('@@')[0].trim();

    if (!binding && title !== 'Engrave' && title !== 'Score') continue;

    for (const path of sibling.querySelectorAll(':scope > path:not([transform])')) {
      const d = path.getAttribute('d');

      if (!d) continue;

      bytes += d.length;

      if (bytes > 4000000 || paths.length >= 4096) return;

      paths.push({ d, fill: (!!binding || title === 'Engrave') && path.getAttribute('fill') !== 'none' });
    }
  }

  return paths.length ? { height, paths, width } : undefined;
}

async function assemble(pages: Page[], read: ReadPath, firstCanvasId: string): Promise<Kit | null> {
  pages.sort((a, b) => a.data.page - b.data.page);

  const { id, name } = pages[0].data;

  if (
    pages.some(({ data }, i) => data.page !== i || data.pages !== pages.length || data.name !== name) ||
    pages.reduce((total, page) => total + page.data.parts.reduce((n, part) => n + (part.panels?.length ?? 1), 0), 0) >
      maxParts
  ) {
    return null;
  }

  const used = new Set<number>();
  const sources: Source[] = [];
  const key = pages[0].data.canvasId ? 'template/' + id : pages[0].canvasId + '/recipe/' + id;

  for (const { canvasId, data, layer } of pages) {
    const paths = new Map<string, Element>();
    const art = surfaceArt(layer, canvasId, firstCanvasId, data.canvasId ? undefined : id + '/' + data.page);

    for (const path of sheetPaths(layer)) {
      const ref = path.getAttribute(cutAttribute);

      if (data.canvasId && ref === 'scrap' && path.localName === 'path') continue;

      if (!ref || path.localName !== 'path' || paths.has(ref) || paths.size >= maxCuts) return null;

      paths.set(ref, path);
    }

    if (art) {
      // Open cuts across a living hinge are slits rather than detached pieces.
      for (const part of data.parts) {
        if (!part.bend) continue;

        for (const index of part.cuts) {
          const d = paths.get('c' + index)?.getAttribute('d');

          if (d) art.paths.push({ d, fill: false });
        }
      }
    }

    const frosted = art && data.canvasId ? { ...art, frosted: true } : undefined;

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

      const source: Source = {
        canvasId,
        group: false,
        id: key + '/' + part.cuts[0],
        kit: {
          ...(data.canvasId ? { bend: part.bend, stitchMm: part.stitchMm } : {}),
          engravingColor: part.engravingColor,
          id: key,
          interior: part.interior,
          layerKey: key + '/' + data.page,
          name,
          pathIds,
          pose: { position: part.position, rotation: part.rotation },
          viewDirection: data.viewDirection,
        },
        layers: [
          {
            art: part.frosted ? frosted : art,
            color,
            material: opacity === undefined ? 'wood' : 'acrylic',
            opacity,
            outlines,
            thickness,
          },
        ],
        name: part.name,
      };

      if (!part.panels) {
        sources.push(source);
        continue;
      }

      // A folded net or shared cut is verified once as a whole. Restore each
      // face to packed coordinates so its UVs still sample the original art.
      if (!data.canvasId) return null;

      const start = new SVG(outlines[0].d).toAbs().commands[0];

      if (start.type !== SVG.MOVE_TO) return null;

      const cos = Math.cos(part.packingAngle ?? 0);
      const sin = Math.sin(part.packingAngle ?? 0);

      try {
        for (const [i, panel] of part.panels.entries()) {
          const d = new SVG(panel.d).toAbs().matrix(cos, sin, -sin, cos, start.x, start.y).encode();
          const outline = { ...outlines[0], d };

          sources.push({
            ...source,
            id: source.id + '/panel/' + i,
            kit: { ...source.kit!, pose: { position: panel.position, rotation: panel.rotation } },
            layers: [{ ...source.layers[0], outlines: [outline] }],
            name: panel.name,
          });
        }
      } catch {
        return null;
      }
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

    const kit = await assemble(pages, read, canvasIds[0]);

    if (kit) kits.push(kit);
  }

  return kits;
}
