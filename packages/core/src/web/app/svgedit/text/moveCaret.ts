const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

const words = new Intl.Segmenter(undefined, { granularity: 'word' });

export const wordBoundary = (value: string, focus: number, forward: boolean): number => {
  const segments = words.segment(value);
  let index = focus;

  while (index >= 0 && index <= value.length) {
    const word = segments.containing(forward ? index : index - 1);

    if (!word) break;

    index = word.index + (forward ? word.segment.length : 0);

    if (word.isWordLike) break;
  }

  return index;
};

// SVG hit testing returns a UTF-16 index, including positions within a glyph.
export const caretAtGlyph = (value: string, index: number, after: boolean): number => {
  const segment = segmenter.segment(value).containing(index);

  return segment ? segment.index + (after ? segment.segment.length : 0) : index;
};

export const moveCaret = (
  input: HTMLInputElement,
  forward: boolean,
  extend: boolean,
  adjacentRow?: (focus: number) => number,
): void => {
  const start = input.selectionStart!;
  const end = input.selectionEnd!;
  const backward = input.selectionDirection === 'backward';
  const anchor = backward ? end : start;
  const focus = backward ? start : end;
  const segments = segmenter.segment(input.value);
  let target: number;

  if (adjacentRow) {
    // A column offset in a different row can land inside a grapheme.
    const index = adjacentRow(focus);

    target = segments.containing(index)?.index ?? input.value.length;
  } else if (!extend && start !== end) {
    target = forward ? end : start;
  } else {
    const segment = segments.containing(forward ? focus : focus - 1);

    target = segment ? segment.index + (forward ? segment.segment.length : 0) : focus;
  }

  if (extend) {
    selectDrag(input, anchor, target);
  } else {
    input.setSelectionRange(target, target);
  }
};

interface CaretRow {
  bboxes: Array<{ height: number; width: number; x: number; y: number }>;
  isWrapped?: boolean;
}

export function rowMarginIndex(rows: CaretRow[], x: number, y: number, vertical: boolean): number {
  let offset = 0;

  for (const { bboxes, isWrapped } of rows) {
    const first = bboxes[0];
    const last = bboxes.at(-1)!;
    const inside = vertical ? x >= first.x && x <= first.x + first.width : y >= first.y && y <= first.y + first.height;

    if (inside) {
      const rtl = !vertical && last.x < first.x;

      if (vertical ? y <= first.y : rtl ? x >= first.x : x <= first.x) return offset;

      if (bboxes.length === 1 || (vertical ? y >= last.y : rtl ? x <= last.x : x >= last.x)) {
        return offset + bboxes.length - 1;
      }
    }

    offset += bboxes.length - (isWrapped ? 1 : 0);
  }

  return -1;
}

export interface PreferredColumn {
  column: number;
  focus: number;
  value: string;
  wrappedEnd?: boolean;
}

export function rowTarget(
  rows: CaretRow[],
  target: number,
  current: PreferredColumn,
  previous: null | PreferredColumn,
): PreferredColumn {
  const { focus, value } = current;
  // The SVG bboxes and DOM selection use UTF-16 offsets. Carry a grapheme
  // count between rows so a multi-unit character still occupies one column.
  const column =
    previous?.focus === focus && previous.value === value
      ? previous.column
      : Array.from(segmenter.segment(value.slice(focus - current.column, focus))).length;
  let offset = 0;

  for (let i = 0; i < target; i++) {
    offset += rows[i].bboxes.length - (rows[i].isWrapped ? 1 : 0);
  }

  const { bboxes, isWrapped } = rows[target];

  const end = offset + bboxes.length - 1;
  const glyphs = Array.from(segmenter.segment(value.slice(offset, end)));
  const next = glyphs[column] ? offset + glyphs[column].index : end;

  return { column, focus: next, value, wrappedEnd: Boolean(isWrapped && next === end) };
}

export function selectDrag(input: HTMLInputElement, anchor: number, focus: number) {
  input.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward');
}
