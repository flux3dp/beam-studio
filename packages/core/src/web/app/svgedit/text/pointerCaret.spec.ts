import { selectionAnchor, verticalGapIndex } from './pointerCaret';

const column = (x: number) => ({
  bboxes: [0, 320, 640, 840].map((y) => ({ height: y === 840 ? 0 : 200, width: 140, x, y })),
});

test('a hit in vertical letter spacing belongs to the visual column, not the surrounding canvas', () => {
  const rows = [column(400), column(200)];

  expect(verticalGapIndex(rows, 470, 290)).toBe(1);
  expect(verticalGapIndex(rows, 210, 560)).toBe(6);
  expect(verticalGapIndex(rows, 370, 290)).toBe(-1);
  expect(verticalGapIndex(rows, 470, 850)).toBe(-1);
  expect(verticalGapIndex(rows, 470, 330)).toBe(-1);
});

test('shift-click preserves the stationary end of a backward selection', () => {
  const input = document.createElement('input');

  input.value = 'ABCDEFG';
  input.setSelectionRange(1, 5, 'backward');
  expect(selectionAnchor(input)).toBe(5);
  input.setSelectionRange(1, 5, 'forward');
  expect(selectionAnchor(input)).toBe(1);
});
