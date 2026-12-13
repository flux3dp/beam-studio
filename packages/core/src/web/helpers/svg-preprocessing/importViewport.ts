import { parseViewBox } from '@core/app/svgedit/operations/import/vectorImport/svgViewport';

function length(raw: null | string, fallback: number) {
  if (!raw || raw === 'auto' || raw === '100%') return fallback;

  const parts = raw.trim().match(/^([.\d+e-]+)\s*(px|mm|cm|in|pt|pc|%)?$/i);
  const units: Record<string, number> = {
    '%': fallback / 100,
    cm: 72 / 2.54,
    in: 72,
    mm: 72 / 25.4,
    pc: 12,
    pt: 1,
    px: 1,
  };

  return parts ? Number(parts[1]) * units[parts[2]?.toLowerCase() ?? 'px'] : Number.NaN;
}

// Match Swiftray geometry.cpp for standalone pages measured before division.
// Keep the SVG in source coordinates so the worker can report estimated axes.
export function importViewport(root: Element) {
  const view = parseViewBox(root.getAttribute('viewBox'));
  const width = length(root.getAttribute('width')?.trim() ?? null, view?.[2] ?? (6000 * 72) / 254);
  const height = length(root.getAttribute('height')?.trim() ?? null, view?.[3] ?? (3750 * 72) / 254);

  return { height, view, width };
}
