import { planGridCoupon } from './coupon';
import { edgesReached, judgementToParameters } from './judgement';

const col = { key: 'power', label: '功率', unit: '%', values: [20, 30, 40, 50, 60, 70] };
const row = { key: 'dottingTime', label: '打點時間', unit: 'µs', values: [40, 60, 80, 100, 120] };
const { cells } = planGridCoupon(col, row);
const keys = ['power', 'dottingTime'];
const judge = (best: null | string, acceptable: string[] = [], unsure = false) => ({ acceptable, best, reasons: [], unsure });

describe('test parameter test judgement', () => {
  test('the best cell gives the values; the accepted cells on its row and column give the ranges', () => {
    const res = judgementToParameters(cells, keys, judge('C3', ['B3', 'D3', 'C2', 'C4']), 'c1');

    expect(res.power).toEqual({ ranges: [[30, 50]], source: 'c1', value: 40 });
    expect(res.dottingTime).toEqual({ ranges: [[60, 100]], source: 'c1', value: 80 });
  });

  test('accepted cells off the best cell row and column do not widen a range', () => {
    const res = judgementToParameters(cells, keys, judge('C3', ['A1', 'F5']), 'c1');

    expect(res.power.ranges).toEqual([[40, 40]]);
    expect(res.dottingTime.ranges).toEqual([[80, 80]]);
  });

  test('a cell left out between two accepted ones splits the range instead of being filled in', () => {
    const res = judgementToParameters(cells, keys, judge('C3', ['A3', 'E3', 'F3']), 'c1');

    expect(res.power.ranges).toEqual([
      [20, 20],
      [40, 40],
      [60, 70],
    ]);
  });

  test('"cannot tell", or no best cell, gives no values at all', () => {
    expect(judgementToParameters(cells, keys, judge('C3', [], true), 'c1')).toEqual({});
    expect(judgementToParameters(cells, keys, judge(null, ['C3']), 'c1')).toEqual({});
    expect(judgementToParameters(cells, keys, judge('Z9'), 'c1')).toEqual({});
  });

  test('an accepted cell on the coupon edge asks for an extension, unless the parameter ends there', () => {
    expect(edgesReached(cells, keys, judge('C3', ['B3']))).toEqual([]);
    expect(edgesReached(cells, keys, judge('F3', ['E3', 'F5']))).toEqual([
      { direction: 'higher', key: 'power' },
      { direction: 'higher', key: 'dottingTime' },
    ]);
    expect(edgesReached(cells, keys, judge('A1'), { dottingTime: [40, 1000], power: [1, 100] })).toEqual([
      { direction: 'lower', key: 'power' },
    ]);
    expect(edgesReached(cells, keys, judge('A1', [], true))).toEqual([]);
  });
});
