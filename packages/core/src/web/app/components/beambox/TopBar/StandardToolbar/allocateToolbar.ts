// Coordinates are relative to the bar. rightWithLabel includes the natural (capped) name.
export interface ToolbarGeometry {
  leftEdges: number[];
  rightIconOnly: number;
  rightWithLabel: number;
}

interface AllocationInput {
  compact: ToolbarGeometry;
  documentWidth: number;
  machineNameWidth: number;
  markerWidth: number;
  normal: ToolbarGeometry;
  previous?: { compact: boolean; level: number };
}

function documentFloor(documentWidth: number, markerWidth: number) {
  return Math.min(documentWidth, Math.max(48, markerWidth));
}

export function needsCompactRow(
  normal: ToolbarGeometry,
  documentWidth: number,
  markerWidth: number,
  wasCompact: boolean,
) {
  const last = normal.leftEdges.length - 1;

  return (
    normal.rightIconOnly - normal.leftEdges[last] - 32 <
    documentFloor(documentWidth, markerWidth) + (wasCompact ? 16 : 0)
  );
}

export function fitMachineName(natural: number, shortage: number) {
  const width = natural - Math.max(0, shortage);

  return width < Math.min(natural, 64) ? 0 : width;
}

export function allocateToolbar({
  compact,
  documentWidth,
  machineNameWidth,
  markerWidth,
  normal,
  previous,
}: AllocationInput) {
  const last = normal.leftEdges.length - 1;
  const floor = documentFloor(documentWidth, markerWidth);
  const dense = needsCompactRow(normal, documentWidth, markerWidth, previous?.compact ?? false);
  const geometry = dense ? compact : normal;
  // Exhaust the toolbar levels before shortening either name. Recover a level only with headroom.
  const fits = geometry.leftEdges.findIndex(
    (left, index) => geometry.rightWithLabel - left - 32 >= documentWidth + (index < (previous?.level ?? 0) ? 16 : 0),
  );
  const level = dense || fits < 0 ? last : fits;
  const left = geometry.leftEdges[level];
  const space = geometry.rightWithLabel - left - 32;
  const target = Math.min(documentWidth, Math.max(120, markerWidth));
  const machineWidth = dense ? 0 : fitMachineName(machineNameWidth, target - space);
  const iconOnly = machineWidth === 0;
  const right = iconOnly ? geometry.rightIconOnly : geometry.rightWithLabel + machineNameWidth - machineWidth;

  return {
    compact: dense,
    documentBudget: Math.min(documentWidth, Math.max(floor, right - left - 32)),
    left,
    level,
    machineWidth,
    right,
  };
}

export function activeTabMinimum(prefixWidth: number, iconWidth: number, starWidth: number) {
  const icon = iconWidth ? iconWidth + 4 : 0;
  const star = starWidth ? starWidth + 2 : 0;
  // Two 8 px insets and the 24 px close target with its 4 px leading gap.
  const width = 16 + icon + prefixWidth + star + 4 + 24;

  return Math.max(96, Math.ceil(width / 4) * 4);
}

export function titlePosition(width: number, left: number, right: number, visibleWidth: number) {
  return Math.max(left + 16, Math.min((width - visibleWidth) / 2, right - 16 - visibleWidth));
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function graphemes(value: string) {
  return Array.from(segmenter.segment(value), ({ segment }) => segment);
}

export function fitName(name: string, budget: number, measure: (text: string) => number) {
  if (measure(name) <= budget) return name;

  const parts = graphemes(name);
  let low = 0;
  let high = parts.length - 1;

  while (low < high) {
    const middle = Math.ceil((low + high) / 2);

    if (measure(parts.slice(0, middle).join('') + '…') <= budget) low = middle;
    else high = middle - 1;
  }

  return parts.slice(0, low).join('').trimEnd() + '…';
}
