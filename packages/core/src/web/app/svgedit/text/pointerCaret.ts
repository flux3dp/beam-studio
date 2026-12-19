interface Column {
  bboxes: Array<{ height: number; width: number; x: number; y: number }>;
  isWrapped?: boolean;
}

// SVG hit testing skips the space between explicitly positioned vertical
// letters. Look up the insertion point using the editor's cached glyph boxes.
export function verticalGapIndex(rows: Column[], x: number, y: number): number {
  let offset = 0;

  for (const { bboxes, isWrapped } of rows) {
    const first = bboxes[0];
    const end = bboxes.length - 1;

    if (end > 1 && x >= first.x && x <= first.x + first.width && y > first.y && y < bboxes[end].y) {
      let low = 1;
      let high = end;

      while (low < high) {
        const mid = (low + high) >>> 1;

        if (bboxes[mid].y < y) low = mid + 1;
        else high = mid;
      }

      const previous = bboxes[low - 1];

      if (low < end && y >= previous.y + previous.height) return offset + low;
    }

    offset += bboxes.length - (isWrapped ? 1 : 0);
  }

  return -1;
}

export function selectionAnchor(input: HTMLInputElement): number {
  return input.selectionDirection === 'backward' ? input.selectionEnd! : input.selectionStart!;
}
