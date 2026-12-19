import type { SVGPathData } from 'svg-pathdata';

import { shapePath } from '@core/app/svgedit/dashes/geometry';
import { crc32 } from '@core/helpers/fcode/crc32';

import { eligibleCorners, nodeEditPath, renderCorners, transformSource, vertexList } from './utils/geometry';
import type { Corner, CornerModel, CornerStyle } from './utils/geometry';

export const cornerAttribute = 'data-vertex-corners';

export function readCorners(elem: Element): CornerModel | null {
  const raw = elem.getAttribute(cornerAttribute);

  if (!raw) return null;

  try {
    const model = JSON.parse(raw) as CornerModel & { outlineCrc: number };

    if (model?.version !== 1 || typeof model.source !== 'string' || !model.corners || Array.isArray(model.corners)) {
      return null;
    }

    const vertices = vertexList(model.source);
    const entries = Object.entries(model.corners);

    if (
      !entries.length ||
      !entries.every(
        ([index, corner]) =>
          /^(0|[1-9]\d*)$/.test(index) &&
          vertices[Number(index)]?.eligible &&
          (corner?.style === 'round' || corner?.style === 'chamfer') &&
          Number.isFinite(corner.size) &&
          corner.size > 0,
      )
    ) {
      return null;
    }

    // An external tool may have replaced d while copying all other attributes.
    if (model.outlineCrc !== crc32(new TextEncoder().encode(elem.getAttribute('d') ?? ''))) return null;

    return { corners: model.corners, source: model.source, version: 1 };
  } catch {
    return null;
  }
}

export function shapeModel(elem: Element): CornerModel | null {
  if (elem.closest('[data-stl], [data-np="1"], [data-textpath-g], [data-tempgroup]')) return null;

  if (elem.localName === 'path') {
    // Inline geometry supersedes d, including metadata for an older contour.
    if (elem.hasAttribute('style') && (elem as SVGElement).style.getPropertyValue('d')) {
      const source = shapePath(elem);

      return source ? { corners: {}, source, version: 1 } : null;
    }

    return readCorners(elem) ?? { corners: {}, source: elem.getAttribute('d') ?? '', version: 1 };
  }

  if (elem.localName !== 'polygon' && elem.localName !== 'polyline') return null;

  const points = elem.getAttribute('points')?.trim();

  if (!points) return null;

  return { corners: {}, source: nodeEditPath(`M${points}${elem.localName === 'polygon' ? 'Z' : ''}`), version: 1 };
}

export function attributesFor(model: CornerModel) {
  const d = renderCorners(model);
  const metadata = Object.keys(model.corners).length
    ? JSON.stringify({ ...model, outlineCrc: crc32(new TextEncoder().encode(d)) })
    : null;

  return { [cornerAttribute]: metadata, d };
}

export function writeCorners(elem: Element, model: CornerModel) {
  const attrs = attributesFor(model);

  if (attrs[cornerAttribute]) elem.setAttribute(cornerAttribute, attrs[cornerAttribute]);
  else elem.removeAttribute(cornerAttribute);

  elem.setAttribute('d', attrs.d);
}

export function remapCorners(elem: Element, matrix: DOMMatrix): boolean {
  const model = readCorners(elem);

  if (!model) return false;

  const source = transformSource(model.source, matrix);
  const vertices = vertexList(source);
  const corners = Object.fromEntries(Object.entries(model.corners).filter(([i]) => vertices[Number(i)]?.eligible));

  writeCorners(elem, { ...model, corners, source });

  return true;
}

export function setCorners(
  model: CornerModel,
  indices: number[],
  update: { size?: number; style?: CornerStyle },
  defaultSize: number,
): CornerModel {
  const corners = { ...model.corners };

  for (const index of indices) {
    const corner: Corner = { ...(corners[index] ?? { size: defaultSize, style: 'round' }), ...update };

    if (corner.size > 0 && Number.isFinite(corner.size)) corners[index] = corner;
    else delete corners[index];
  }

  return { ...model, corners };
}

// When disassembling a trace we already have its absolute commands. Retain
// only eligible indices, never the command objects or the current selection.
const mappedCorners = new WeakMap<Element, { eligible: Set<number>; source: string }>();

export function rememberMappedCorners(elem: Element, source: string, commands: SVGPathData['commands']) {
  mappedCorners.set(elem, { eligible: eligibleCorners(commands), source });
}

export function cornerSelection(elem: Element, selected?: number[]) {
  try {
    const model = shapeModel(elem);

    if (!model) return null;

    const mapped = mappedCorners.get(elem);

    if (mapped?.source === model.source) {
      const indices = selected ? selected.filter((i) => mapped.eligible.has(i)) : [...mapped.eligible];

      return indices.length ? { indices, model } : null;
    }

    const vertices = vertexList(model.source);
    const targets = selected ?? vertices.map((_, i) => i);
    const indices = targets.filter((i) => vertices[i]?.eligible);

    return indices.length ? { indices, model } : null;
  } catch {
    // Incomplete or malformed path/points strings have no editable corner handles.
    return null;
  }
}
