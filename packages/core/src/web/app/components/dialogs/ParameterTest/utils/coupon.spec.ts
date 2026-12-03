import { planGridCoupon } from './coupon';

const col = { key: 'power', label: '功率', unit: '%', values: [20, 30, 40, 50, 60, 70] };
const row = { key: 'dottingTime', label: '打點時間', unit: 'µs', values: [40, 60, 80, 100, 120] };

describe('test parameter test coupon plan', () => {
  test('one cell per pair, lettered by column and numbered by row', () => {
    const plan = planGridCoupon(col, row);

    expect(plan.cells).toHaveLength(30);
    expect(plan.cells[0]).toEqual({ id: 'A1', values: { dottingTime: 40, power: 20 }, x: 4, y: 4 });
    expect(plan.cells.find((c) => c.id === 'C3')).toEqual({
      id: 'C3',
      values: { dottingTime: 80, power: 40 },
      x: 19,
      y: 19,
    });
    expect(plan.cells.at(-1)!.id).toBe('F5');
  });

  test('the coupon fits a slot, labels sit in the bands, and the warm-up block is clear of the grid', () => {
    const plan = planGridCoupon(col, row);

    expect(plan.widthMm).toBeCloseTo(47.5);
    expect(plan.heightMm).toBeCloseTo(40);
    expect(plan.colLabels.map((l) => l.text).join('')).toBe('ABCDEF');
    expect(plan.rowLabels.map((l) => l.text).join('')).toBe('12345');
    expect(plan.colLabels[0]).toEqual({ text: 'A', x: 7, y: 2 });
    expect(plan.rowLabels[4]).toEqual({ text: '5', x: 2, y: 37 });
    // the warm-up block ends before the first cell and the first labels begin
    expect(plan.warmup.x + plan.warmup.size).toBeLessThanOrEqual(plan.cells[0].x);
    expect(plan.warmup.y + plan.warmup.size).toBeLessThanOrEqual(plan.cells[0].y);
  });
});
