import { caretAtGlyph, moveCaret, rowMarginIndex, rowTarget, selectDrag, wordBoundary } from './moveCaret';

const inputAtEnd = (value: string) => {
  const input = document.createElement('input');

  input.value = value;
  input.setSelectionRange(value.length, value.length);

  return input;
};

it.each(['😀', '👩‍🔬', 'e\u0301'])('moves across %s without splitting it', (character) => {
  const input = inputAtEnd(`A${character}B`);

  moveCaret(input, false, false);
  moveCaret(input, false, false);
  expect(input.selectionStart).toBe(1);
  moveCaret(input, true, true);
  expect(input.value.slice(input.selectionStart!, input.selectionEnd!)).toBe(character);
});

it('keeps the selection anchor when extending and reversing a selection', () => {
  const input = inputAtEnd('HELLO');

  moveCaret(input, false, true);
  expect([input.selectionStart, input.selectionEnd]).toEqual([4, 5]);
  moveCaret(input, false, true);
  moveCaret(input, true, true);
  expect([input.selectionStart, input.selectionEnd]).toEqual([4, 5]);
  input.setRangeText('Y');
  expect(input.value).toBe('HELLY');
});

it('collapses a selection to its leading edge on Left', () => {
  const input = inputAtEnd('HELLO');

  input.select();
  moveCaret(input, false, false);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 0]);
});

it('avoids splitting a character when changing rows', () => {
  const input = inputAtEnd('A😀B\u0085CD');

  moveCaret(input, false, true, () => 2);
  expect([input.selectionStart, input.selectionEnd]).toEqual([1, 7]);
});

it.each(['😀', '👩‍🔬', 'e\u0301'])('snaps pointer hits on %s to a full grapheme', (character) => {
  const value = `A${character}B`;

  for (let i = 1; i <= character.length; i++) {
    expect(caretAtGlyph(value, i, false)).toBe(1);
    expect(caretAtGlyph(value, i, true)).toBe(1 + character.length);
  }
});

it('skips punctuation between words, including selections and manual line breaks', () => {
  const input = inputAtEnd('Hello,\u0085World');

  moveCaret(input, false, true, (focus) => wordBoundary(input.value, focus, false));
  expect([input.selectionStart, input.selectionEnd]).toEqual([7, 12]);
  expect(wordBoundary(input.value, 7, false)).toBe(0);
  expect(wordBoundary(input.value, 5, true)).toBe(12);
  expect(wordBoundary(input.value, 12, true)).toBe(12);
});

const row = (y: number, length: number) => ({
  bboxes: Array.from({ length: length + 1 }, (_, i) => ({ height: 10, width: 10, x: i * 10, y })),
});

it('places a drag into a short row margin after the last glyph, counting only manual breaks', () => {
  const rows = [row(0, 6), { ...row(10, 3), isWrapped: true }, row(20, 2)];

  expect(rowMarginIndex(rows, 40, 25, false)).toBe(12);
  expect(rowMarginIndex(rows, -5, 25, false)).toBe(10);
  expect(rowMarginIndex(rows, 45, 50, false)).toBe(-1);
});
it('clips an offset on a short line but accepts the original column on the next line', () => {
  const rows = [row(0, 6), row(10, 1), row(20, 6)];

  const value = 'ABCDEF\u0085X\u0085PQRSTU';
  const middle = rowTarget(rows, 1, { column: 6, focus: 15, value }, null);

  expect(middle.focus).toBe(8);
  expect(rowTarget(rows, 0, { column: 1, focus: 8, value }, middle).focus).toBe(6);
  expect(rowTarget(rows, 0, { column: 0, focus: 7, value }, middle).focus).toBe(0);
});
it('extends a backward drag from its left-hand focus', () => {
  const input = inputAtEnd('ABCDEF');

  selectDrag(input, 5, 2);
  moveCaret(input, false, true);
  expect([input.selectionStart, input.selectionEnd, input.selectionDirection]).toEqual([1, 5, 'backward']);
});

it.each(['😀', '👩‍🔬', 'e\u0301'])('counts %s as a single column when moving in both directions', (character) => {
  const value = `ABC\u0085${character.repeat(3)}`;
  const rows = [row(0, 3), row(10, character.length * 3)];
  const focus = 4 + character.length * 2;

  expect(rowTarget(rows, 1, { column: 2, focus: 2, value }, null).focus).toBe(focus);
  expect(rowTarget(rows, 0, { column: character.length * 2, focus, value }, null).focus).toBe(2);
});

it('keeps the previous-row affinity at the end of a wrapped line', () => {
  const rows = [{ ...row(0, 3), isWrapped: true }, { ...row(10, 2), isWrapped: true }, row(20, 3)];
  const value = 'ABCDEFGH';
  const next = rowTarget(rows, 1, { column: 3, focus: 3, value }, null);

  expect(next).toMatchObject({ focus: 5, wrappedEnd: true });
  expect(rowTarget(rows, 0, { column: 2, focus: 5, value }, next)).toMatchObject({ focus: 3, wrappedEnd: true });
});

it('preserves the logical ends when dragging past a right-to-left row', () => {
  const rtl = row(0, 4);

  rtl.bboxes.reverse();
  expect(rowMarginIndex([rtl], 240, 5, false)).toBe(0);
  expect(rowMarginIndex([rtl], -240, 5, false)).toBe(4);
  expect(rowMarginIndex([rtl], 15, 5, false)).toBe(-1);
});
