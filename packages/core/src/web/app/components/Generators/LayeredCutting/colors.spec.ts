import { buildStack, defaults } from './build';
import { original, paintStack, palettes, sheetColors } from './colors';
import { labels } from './labels';
import { scene } from './scenes';

test.each([2, 3, 4, 5, 6])('every palette is named and uses %i different sheet colors', (count) => {
  labels.forEach((t) => expect(t.colors).toHaveLength(palettes.length));
  palettes.forEach((scale, palette) => {
    const colors = sheetColors({ ...original, palette }, count);

    expect(new Set(colors).size).toBe(count);
    expect(colors[0]).toBe(scale[0]);
    expect(colors.at(-1)).toBe(scale.at(-1));
    colors.forEach((color) => expect(color).toMatch(/^#[a-f0-9]{6}$/));
  });
});

test('reverses edits and changes assembly finishes without mutating or rebuilding a single path', () => {
  const stack = buildStack(scene('coast'), defaults, 'Sheet');

  if (typeof stack === 'string') throw new Error(stack);

  const finish = { edits: { 1: '#ffffff' }, palette: 11, reversed: true };
  const painted = paintStack(stack, sheetColors(finish, 5));

  expect(painted.parts[3].color).toBe('#ffffff');
  expect(stack.parts[3].color).not.toBe('#ffffff');
  expect(painted.parts.map((p) => p.color)).toEqual(sheetColors({ ...finish, reversed: false }, 5).reverse());
  expect(painted.cut).toBe(stack.cut);
  expect(painted.pages).toBe(stack.pages);
  painted.parts.forEach((part, i) => expect(part.cuts).toBe(stack.parts[i].cuts));
});
