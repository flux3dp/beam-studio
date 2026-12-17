import type { TextPlacement } from '@core/helpers/svg-preprocessing/editableText';

interface Part {
  source: Document;
  texts?: TextPlacement[];
}

export interface GuideSource {
  d: string;
  fill: string;
  fillRule: string;
  groups?: string[];
  index: number;
  stroke: string;
}

// The divider assigns an identity only when the painted path and text guide use the
// same coordinates. Never infer a link from coincident geometry or the original SVG id.
export function takeGuideSources(parts: Part[], laser: boolean, sourceGroups?: WeakMap<Element, string[]>) {
  const geometry = new Map<number, string>();
  const byPart = new Map<Document, GuideSource[]>();

  for (const { texts } of parts) {
    for (const { guide } of texts ?? []) {
      if (laser && guide?.index !== undefined) geometry.set(guide.index, guide.d);
    }
  }

  for (const { source } of parts) {
    for (const path of source.querySelectorAll('path[data-guide-index]')) {
      const index = Number(path.getAttribute('data-guide-index'));
      const d = geometry.get(index);

      path.removeAttribute('data-guide-index');

      if (!d || path.parentNode !== source.documentElement || path.hasAttribute('stroke-dasharray')) continue;

      const fill = path.getAttribute('fill') ?? 'none';
      const stroke = path.getAttribute('stroke') ?? 'none';
      const simple = /^(?:none|rgb\([\d.]+%, [\d.]+%, [\d.]+%\))$/;

      if (!simple.test(fill) || !simple.test(stroke) || (fill === 'none' && stroke === 'none')) continue;

      const fillRule = path.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero';
      const sources = byPart.get(source) ?? [];

      sources.push({ d, fill, fillRule, groups: sourceGroups?.get(path), index, stroke });
      byPart.set(source, sources);
      geometry.delete(index);
      path.remove();
    }
  }

  return byPart;
}
