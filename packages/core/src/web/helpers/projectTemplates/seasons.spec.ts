import { getActiveSeasons } from './seasons';

describe('getActiveSeasons', () => {
  test.each([
    [new Date(2026, 11, 11), ['christmas']],
    [new Date(2026, 10, 20), ['thanksgiving', 'christmas']],
    [new Date(2027, 1, 1), ['lunar_new_year', 'valentine']],
    [new Date(2026, 2, 3), []],
    [new Date(2026, 9, 31), ['halloween']],
  ])('%s', (date, expected) => {
    expect(getActiveSeasons(date).sort()).toEqual([...expected].sort());
  });
});
