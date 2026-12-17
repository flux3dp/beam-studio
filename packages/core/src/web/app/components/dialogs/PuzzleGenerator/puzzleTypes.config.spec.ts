import { getPuzzleTypeById } from './puzzleTypes.config';

test.each(['rectangle', 'hexagon'])('%s radii are physical length controls on both the board and the puzzle', (id) => {
  const { properties } = getPuzzleTypeById(id)!;

  expect(properties).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ key: 'radius', unit: 'mm' }),
      expect.objectContaining({
        children: expect.arrayContaining([expect.objectContaining({ key: 'border.radius', unit: 'mm' })]),
        key: 'border',
      }),
    ]),
  );
});
