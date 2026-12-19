import paper from 'paper';

import NS from '@core/app/constants/namespaces';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';
import { ORIGINAL_LAYER_ATTR } from '@core/app/svgedit/layer/layerNames';
import { isNounProjectElement, NOUN_PROJECT_SELECTOR } from '@core/app/svgedit/utils/nounProject';
import type { WorkareaBoundary } from '@core/app/svgedit/workarea';

import { check, prepareShape, selectionMatrix } from './geometry';

const blocked = [
  '.lock',
  '[data-lock="true"]',
  '[data-group-ids]',
  '[data-code]',
  '[data-props]',
  '[data-tabs]',
  '[data-symbol-instance]',
  '[data-symbol-ref]',
  '[data-symbol-layer]',
  '[data-stl]',
  '[data-stl-kind]',
  '[data-stl-photo]',
  '[data-pnc-hidden]',
  '[data-pnc-cut]',
  '[data-pass-through]',
  '[data-textpath]',
  '[data-trapezoid]',
  '[data-clipRect]',
  '[data-params-label]',
  '[data-vt-type]:not([data-vt-type="0"])',
  '[data-imageborder]',
  '[href]',
  '[requiredFeatures]',
  '[systemLanguage]',
].join(',');

function validate(node: SVGElement, layer: boolean) {
  check(!node.matches(blocked));

  const css = getComputedStyle(node);
  const read = (key: string) => css.getPropertyValue(key) || node.getAttribute(key);

  check(read('display') !== 'none' && !['collapse', 'hidden'].includes(read('visibility') ?? ''));
  for (const attr of ['filter', 'mask-image', 'marker-start', 'marker-mid', 'marker-end', 'stroke-dasharray']) {
    check(!read(attr) || read(attr) === 'none');
  }

  const clip = read('clip-path');

  check(!clip || clip === 'none' || (layer && /^url\(["']?#scene_mask["']?\)$/.test(clip)));
  check(!node.hasAttribute('mask') && !node.style.mask && (!css.mixBlendMode || css.mixBlendMode === 'normal'));
  check(!css.paintOrder || css.paintOrder === 'normal');
  check(!node.style.transform && (!css.transformOrigin || css.transformOrigin === '0px 0px'));

  if (node.getAttribute('transform')?.trim()) check((node as SVGGraphicsElement).transform?.baseVal.numberOfItems);

  if (layer) {
    check(Number(read('opacity') ?? '1') === 1);
  } else {
    // Imported titles and descriptions do not paint. copyGeometry rebuilds
    // the vector without copying private names or descriptions.
    check(node.matches(dashShapes) && Array.from(node.children).every((child) => child.matches('title,desc')));
    check(!['d', 'x', 'y', 'width', 'height', 'rx', 'ry', 'cx', 'cy', 'r'].some((p) => node.style.getPropertyValue(p)));
  }

  return css;
}

// A multi-selection is reparented and its strokes are highlighted with
// !important. Computed member styles alone cannot recover an author stroke
// or a selector that depends on the original layer. Inspect active SVG rules
// once, without modifying the live selection or mounting copies of the art.
function checkTemporaryStyles(layer: SVGElement, group: SVGElement) {
  let budget = 100_000;

  for (const style of layer.parentElement!.querySelectorAll<SVGStyleElement>('style')) {
    const { sheet } = style;

    check(sheet);

    if (sheet.disabled) continue;

    for (const rule of sheet.cssRules) {
      check(rule instanceof CSSStyleRule && !rule.cssRules?.length);
      check(rule.selectorText.length <= 4096);

      for (const selector of rule.selectorText.split(',')) {
        budget -= group.childElementCount;
        check(budget >= 0);

        // Simple selectors keep matching after a move. A layer-dependent
        // declaration or a compound selector we cannot verify is ambiguous.
        const parts = selector.trim().split(/\s*>\s*|\s+/);

        check(parts.length <= 2 && parts.every((part) => /^[\w.*#-]+$/.test(part)));

        const [parent, child] = parts;

        if (child) {
          if (layer.matches(parent) || group.matches(parent)) check(!group.querySelector(child));
        } else {
          check(!layer.matches(selector) && !group.matches(selector));
        }

        if (rule.style.getPropertyValue('stroke') || rule.style.getPropertyValue('all')) {
          check(!group.querySelector(selector));
        }
      }
    }
  }
}

// Reconstruct the original stack using only references. Mirrors the reverse insertion
// in SelectionManager.ungroupTempGroup, without reparenting live artwork.
function ordered(layer: SVGElement, members: SVGElement[], temp: boolean) {
  const stack = Array.from(layer.children) as SVGElement[];
  const selected = new Set(members);

  if (temp) {
    for (const member of [...members].reverse()) {
      const next = member.getAttribute('data-next-sibling');
      const index = next ? stack.findIndex((elem) => elem.id === next) : stack.length;

      check(index >= 0);
      stack.splice(index, 0, member);
    }
  }

  const result = stack.filter((elem) => selected.has(elem));

  check(result.length === members.length);

  return result;
}

export interface SelectionInput {
  boundary: WorkareaBoundary;
  layers: SVGGElement[];
  selected: SVGElement[];
  temp: boolean;
}

function build({ boundary, layers, selected, temp }: SelectionInput) {
  const first = selected[0];
  const members = temp ? (Array.from(first.children) as SVGElement[]) : selected;
  const layer = temp
    ? layers.find(
        (g) => g.querySelector(':scope > title')?.textContent === members[0]?.getAttribute(ORIGINAL_LAYER_ATTR),
      )
    : layers.find((g) => g === first.parentNode);

  check(layer?.parentElement?.id === 'svgcontent' && layer.isConnected && layer.matches('g.layer'));
  check(members.length > 0 && members.length <= 1000);

  if (temp) {
    check(selected.length === 1 && first.parentElement === layer.parentElement && !first.getAttribute('transform'));
    check(
      members.every(
        (member) => member.getAttribute(ORIGINAL_LAYER_ATTR) === members[0].getAttribute(ORIGINAL_LAYER_ATTR),
      ),
    );
    // The editor moves a multi-selection outside its layer. Inherited paint would be ambiguous.
    check(!layer.hasAttribute('transform') && !first.matches(blocked));
    for (const node of [first, layer]) {
      check(!Array.from(node.attributes).some(({ name }) => /^(?:fill|stroke|color)/.test(name)));
      check(!Array.from(node.style).some((key) => /^(?:fill|stroke|color)/.test(key)));
    }
    validate(first, true);
    checkTemporaryStyles(layer, first);
  }

  if (isNounProjectElement(layer)) return 'restricted' as const;

  const layerStyle = validate(layer, true);
  const sources = ordered(layer, members, temp);
  const parent = selectionMatrix(layer, new paper.Matrix(), layerStyle);
  let budget = 1_000_000;
  const shapes = sources.map((source) => {
    const css = validate(source, false);
    const path = css.getPropertyValue('d');

    budget -= Math.max(path.length, source.getAttribute('d')?.length ?? source.getAttribute('points')?.length ?? 0);
    check(budget >= 0);

    return prepareShape(source, parent, css);
  });
  const x = Math.min(...shapes.map((s) => s.minX));
  const y = Math.min(...shapes.map((s) => s.minY));
  const right = Math.max(...shapes.map((s) => s.maxX));
  const bottom = Math.max(...shapes.map((s) => s.maxY));
  const width = right - x;
  const height = bottom - y;
  const svg = document.createElementNS(NS.SVG, 'svg');

  check(Number.isFinite(width + height));
  svg.setAttribute('width', String(width / 10) + 'mm');
  svg.setAttribute('height', String(height / 10) + 'mm');
  svg.setAttribute('viewBox', [0, 0, width, height].join(' '));
  for (const {
    copy,
    matrix: { a, b, c, d, tx, ty },
  } of shapes) {
    copy.setAttribute('transform', 'matrix(' + [a, b, c, d, tx - x, ty - y].join(' ') + ')');
    svg.appendChild(copy);
  }

  let excluded = 0;

  for (const group of layers) {
    for (const object of group.children) {
      if (!object.matches('title,desc,defs,filter,style,metadata,[data-imageborder]')) excluded += 1;
    }
  }

  return {
    content: new XMLSerializer().serializeToString(svg),
    excluded: excluded - (temp ? 0 : sources.length),
    height: height / 10,
    layer,
    origin: { x, y },
    outside: x < boundary.minX || y < boundary.minY || right > boundary.maxX || bottom > boundary.maxY,
    sources,
    width: width / 10,
  };
}

export function selectedSvg(input: SelectionInput) {
  try {
    if (input.selected.some((el) => isNounProjectElement(el) || el.querySelector(NOUN_PROJECT_SELECTOR))) {
      return 'restricted' as const;
    }

    return build(input);
  } catch {
    return 'unsupported' as const;
  }
}

export type Preview = Exclude<ReturnType<typeof selectedSvg>, string>;

export function isCurrent(preview: Preview, current: ReturnType<typeof selectedSvg>) {
  return (
    typeof current !== 'string' &&
    current.content === preview.content &&
    current.origin.x === preview.origin.x &&
    current.origin.y === preview.origin.y &&
    current.layer === preview.layer &&
    current.excluded === preview.excluded &&
    current.outside === preview.outside &&
    current.sources.every((source, i) => source === preview.sources[i])
  );
}
