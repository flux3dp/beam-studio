import { activeTabMinimum, allocateToolbar, fitName, graphemes, titlePosition } from './allocateToolbar';

const allocate = (
  right: number,
  previous?: { compact: boolean; level: number },
  documentWidth = 180,
  markerWidth = 14,
) =>
  allocateToolbar({
    compact: { leftEdges: [300, 260, 240], rightIconOnly: right + 200, rightWithLabel: right + 80 },
    documentWidth,
    machineNameWidth: 100,
    markerWidth,
    normal: { leftEdges: [480, 360, 320], rightIconOnly: right + 120, rightWithLabel: right },
    previous,
  });

test.each([
  // Every level is tried at full filename and label width before either starts to shorten.
  [692, 0, 180, 100],
  [691, 1, 180, 100],
  [571, 2, 180, 100],
  [520, 2, 168, 100],
  [472, 2, 120, 100],
  [471, 2, 120, 99],
  [436, 2, 120, 64],
  // Switching to the icon frees the padding, inline status and name, restoring document space.
  [435, 2, 180, 0],
  [320, 2, 88, 0],
  [280, 2, 48, 0],
])('right edge %p allocates level %p, document %p and machine %p', (right, level, documentBudget, machineWidth) => {
  expect(allocate(right)).toMatchObject({ compact: false, documentBudget, level, machineWidth });
});

test('short names retain their natural width, and a short machine label never expands', () => {
  expect(allocate(500, undefined, 30)).toMatchObject({ documentBudget: 30, machineWidth: 100 });
  expect(
    allocateToolbar({
      compact: { leftEdges: [10], rightIconOnly: 320, rightWithLabel: 300 },
      documentWidth: 32,
      machineNameWidth: 24,
      markerWidth: 10,
      normal: { leftEdges: [40], rightIconOnly: 320, rightWithLabel: 300 },
    }),
  ).toMatchObject({ documentBudget: 32, machineWidth: 24 });
});

test('recovery of each toolbar level needs 16 px of headroom', () => {
  expect(allocate(587, { compact: false, level: 2 }).level).toBe(2);
  expect(allocate(588, { compact: false, level: 2 }).level).toBe(1);
  expect(allocate(707, { compact: false, level: 1 }).level).toBe(1);
  expect(allocate(708, { compact: false, level: 1 }).level).toBe(0);
});

test('compact mode uses normal geometry for both thresholds and protects the actual markers', () => {
  expect(allocate(279)).toMatchObject({ compact: true, left: 240, machineWidth: 0 });
  expect(allocate(295, { compact: true, level: 2 }).compact).toBe(true);
  expect(allocate(296, { compact: true, level: 2 }).compact).toBe(false);
  expect(allocate(290, undefined, 180, 59).compact).toBe(true);
  expect(allocate(291, undefined, 180, 59)).toMatchObject({ compact: false, documentBudget: 59 });
});

test('centers the visible group on the window and shifts only for a collision', () => {
  expect(titlePosition(1024, 220, 620, 50)).toBe(487);
  expect(titlePosition(1024, 220, 615, 50)).toBe(487);
  expect(titlePosition(1024, 220, 510, 50)).toBe(444);
  expect(titlePosition(1024, 500, 700, 100)).toBe(516);
});

test('fits the longest prefix at a grapheme boundary, including combining marks and ZWJ emoji', () => {
  const name = 'a\u0301👩‍🔧ก้字';
  const measure = (value: string) => graphemes(value).length * 10;

  expect(fitName(name, 40, measure)).toBe(name);
  expect(fitName(name, 39, measure)).toBe('a\u0301👩‍🔧…');
  expect(fitName(name, 10, measure)).toBe('…');
});

test('the native active tab reserves its measured prefix, icon, star and close target', () => {
  expect(activeTabMinimum(20, 0, 0)).toBe(96);
  expect(activeTabMinimum(70, 0, 0)).toBe(116);
  expect(activeTabMinimum(70.5, 24, 8)).toBe(156);
});
