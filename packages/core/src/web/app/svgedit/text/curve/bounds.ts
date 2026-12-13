// Chromium includes off-path glyphs around (0, 0) in the native text and
// group boxes, even though those glyphs have empty character extents.
export const isClipped = ({ height, width }: DOMRect) => !height && !width;

export function curveBounds(text: SVGTextElement) {
  const count = text.getNumberOfChars();

  // Ordinary fitting labels stay constant-time during a grip drag.
  if (!count || (!isClipped(text.getExtentOfChar(0)) && !isClipped(text.getExtentOfChar(count - 1)))) {
    return text.getBBox();
  }

  let x = Infinity;
  let y = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  for (let i = 0; i < count; i++) {
    const rect = text.getExtentOfChar(i);

    if (isClipped(rect)) continue;

    x = Math.min(x, rect.x);
    y = Math.min(y, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }

  if (!Number.isFinite(x)) return { height: 0, width: 0, x: 0, y: 0 };

  return { height: bottom - y, width: right - x, x, y };
}
