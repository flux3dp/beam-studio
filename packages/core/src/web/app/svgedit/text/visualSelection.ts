interface Glyph {
  height: number;
  runStart?: number;
  width: number;
  x: number;
  y: number;
}

// The final box is the caret after the last glyph. A right-to-left line
// advances toward smaller X coordinates as its logical offset increases.
export const isRightToLeft = (boxes: Glyph[]): boolean => boxes.length > 1 && boxes[0].x > boxes.at(-1)!.x;

// Logical neighbours can be separated on screen by an entire bidi run. Follow
// cached run boundaries backwards from the last selected glyph, so dragging a
// long selection only visits the visible runs, without measuring glyphs again.
export function selectedRuns(boxes: Glyph[], start: number, end: number): Glyph[] {
  const runs: Glyph[] = [];

  while (end > start) {
    const last = boxes[end - 1];
    const from = Math.max(start, last.runStart ?? 0);
    const { height, x, y } = boxes[from];
    const right = last.x + last.width;

    runs.push({ height, width: Math.abs(right - x), x: Math.min(x, right), y });
    end = from;
  }

  return runs;
}
