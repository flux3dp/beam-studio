import { calculateSheetFit } from './arraySheetFit';

it('uses the exact pitch the form can display, including fractional inches', () => {
  const sheet = { gap: 0.01, height: 2, margin: 0, width: 1.02 };

  expect(calculateSheetFit(sheet, 0.3333, 1, 2)?.data).toEqual({ column: 2, dx: 0.35, dy: 1.01, row: 1 });
  expect(calculateSheetFit({ ...sheet, width: 1.04 }, 0.3333, 1, 2)?.total).toBe(3);
  expect(calculateSheetFit(sheet, 0.33, 1, 2)?.data.column).toBe(3);
  expect(calculateSheetFit(sheet, Number.NaN, 1, 2)).toBeNull();
  expect(calculateSheetFit({ ...sheet, margin: -1 }, 1, 1, 2)).toBeNull();
  expect(calculateSheetFit({ ...sheet, height: null }, 1, 1, 2)).toBeNull();
});
