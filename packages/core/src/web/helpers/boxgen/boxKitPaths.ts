import { SVGPathData as SVG } from 'svg-pathdata';
import { v4 as uuid } from 'uuid';

import type { Matrix, Outline } from '@core/app/components/beambox/PathPreview/ObjectPreview/types';
import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';
import type { IController } from '@core/interfaces/IBoxgen';

import { type BoxSize, kitAttribute, type PageData } from './boxKitData';
import type { getLayouts } from './Layout';

// Compare the actual closed polygon at the generator's 0.001 mm resolution. Ignore sheet placement
// and spelling (e.g. relative H/V after saving), but retain the order and direction of the edges.
function signature({ d, matrix }: Outline): null | number[] {
  if (!d || d.length > 1000000) return null;

  const commands = new SVG(d)
    .toAbs()
    .normalizeHVZ(false)
    .matrix(...matrix).commands;
  const start = commands[0];

  if (
    commands.length < 4 ||
    commands.length > 60000 ||
    start.type !== SVG.MOVE_TO ||
    !Number.isFinite(start.x + start.y) ||
    Math.max(Math.abs(start.x), Math.abs(start.y)) > 100000 ||
    commands.at(-1)?.type !== SVG.CLOSE_PATH
  ) {
    return null;
  }

  const coordinates: number[] = [];

  for (let i = 1; i < commands.length - 1; i++) {
    const point = commands[i];

    if (
      point.type !== SVG.LINE_TO ||
      !Number.isFinite(point.x + point.y) ||
      Math.max(Math.abs(point.x), Math.abs(point.y)) > 100000
    ) {
      return null;
    }

    const x = Math.round((point.x - start.x) * 1000);
    const y = Math.round((point.y - start.y) * 1000);

    // The SVG editor can emit an explicit line back to M before the closing Z.
    if (i === commands.length - 2 && !x && !y) break;

    coordinates.push(x, y);
  }

  return coordinates;
}

// Reading baseVal is non-mutating and works even on a hidden sheet. Never consolidate live transforms.
function pathMatrix(path: Element): Matrix {
  const parent = path.parentElement;

  if (!path.hasAttribute('transform') && !parent?.hasAttribute('transform')) return [0.1, 0, 0, 0.1, 0, 0];

  let result = new DOMMatrix().scale(0.1);

  for (const node of [parent, path]) {
    if (!node?.hasAttribute('transform')) continue;

    const transforms = (node as SVGGraphicsElement).transform.baseVal;

    for (let i = 0; i < transforms.numberOfItems; i++) result = result.multiply(transforms.getItem(i).matrix);
  }

  return [result.a, result.b, result.c, result.d, result.e, result.f];
}

// Disassembling the imported uses may put all shapes in a temporary selection beside the layers.
function pagePaths(layer: SVGGElement): Element[] {
  const paths = Array.from(layer.children).filter((child) => !child.matches('title,desc,defs,filter,metadata'));
  const title = layer.querySelector('title')?.textContent;

  if (title) {
    const selection = layer.parentElement?.querySelector(':scope > [data-tempgroup="true"]');

    for (const child of selection?.children ?? []) {
      if (child.getAttribute(ORIGINAL_LAYER_ATTR) === title) paths.push(child);
    }
  }

  return paths;
}

export function matchPage(layer: SVGGElement, expectedPaths: string[]): null | Outline[] {
  const paths = pagePaths(layer);

  if (
    paths.length !== expectedPaths.length ||
    paths.some(
      (path) =>
        !path.matches('path') || path.matches('[clip-path],[mask],[stroke-dasharray]:not([stroke-dasharray="none"])'),
    )
  ) {
    return null;
  }

  try {
    const available = paths.map((path) => {
      const outline = { d: path.getAttribute('d') ?? '', matrix: pathMatrix(path) };

      return { check: signature(outline), outline };
    });
    const ordered: Outline[] = [];

    // Selection and stacking can reorder panels. Consume each match once, even for identical pairs.
    for (const d of expectedPaths) {
      const expected = signature({ d, matrix: [1, 0, 0, 1, 0, 0] });

      if (!expected) return null;

      const index = available.findIndex(
        ({ check }) => check?.length === expected.length && check.every((n, i) => n === expected[i]),
      );

      if (index < 0) return null;

      ordered.push(available.splice(index, 1)[0].outline);
    }

    return ordered;
  } catch {
    return null;
  }
}

type LayoutPage = ReturnType<typeof getLayouts>['pages'][number];

export function recordBoxKit(
  pages: Array<{ layer?: SVGGElement; layout: LayoutPage }>,
  box: IController,
  radius: number,
): void {
  const id = uuid();
  const size: BoxSize = [box.width, box.depth, box.height, box.sheetThickness];
  const slot: PageData['slot'] = box.joint === 't-slot' ? [box.tSlotDiameter, box.tSlotLength] : undefined;
  const records = new Map<SVGGElement, PageData>();

  for (const [page, { layer, layout }] of pages.entries()) {
    if (!layer || records.has(layer) || layer.hasAttribute(kitAttribute)) return;

    if (
      !matchPage(
        layer,
        layout.shape.map((path) => path.props.d),
      )
    ) {
      return;
    }

    records.set(layer, {
      id,
      page,
      pages: pages.length,
      radius,
      roles: layout.roles,
      sides: box.sides,
      size,
      slot,
      tooth: box.teethLength,
      v: 1,
    });
  }

  // These layers already belong to the generator's undo batch. Require all pages before marking any.
  records.forEach((data, layer) => layer.setAttribute(kitAttribute, JSON.stringify(data)));
}
