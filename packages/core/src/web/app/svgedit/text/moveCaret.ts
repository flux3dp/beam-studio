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
    input.setSelectionRange(
      Math.min(anchor, target),
      Math.max(anchor, target),
      target < anchor ? 'backward' : 'forward',
    );
  } else {
    input.setSelectionRange(target, target);
  }
};
