import { getVisibleCount } from './overflow';

describe('getVisibleCount', () => {
  test('everything fits: all swatches, no More button', () => {
    // 20 x 28 + 16 padding
    expect(getVisibleCount(576, 20, 0)).toBe(20);
    expect(getVisibleCount(970, 20, 0)).toBe(20);
    // 3 extra colours: 23 x 28 + 9 for the divider + 16
    expect(getVisibleCount(669, 20, 3)).toBe(23);
  });

  test('one pixel short: the last cell goes to the More button', () => {
    expect(getVisibleCount(575, 20, 0)).toBe(18);
    expect(getVisibleCount(668, 20, 3)).toBe(21);
  });

  test('a tablet-width canvas keeps fourteen swatches and the More button', () => {
    expect(getVisibleCount(457, 20, 0)).toBe(14);
  });

  test('extra colours take the room that is left at the usual desktop widths', () => {
    // window 1024: all twenty and four extra colours
    expect(getVisibleCount(713, 20, 4)).toBe(24);
    expect(getVisibleCount(713, 20, 5)).toBe(23);
    // window 1280
    expect(getVisibleCount(969, 20, 13)).toBe(33);
    expect(getVisibleCount(969, 20, 14)).toBe(32);
  });

  test('never negative, and nothing but the button when there is no room', () => {
    expect(getVisibleCount(40, 20, 0)).toBe(0);
    expect(getVisibleCount(0, 20, 0)).toBe(0);
    expect(getVisibleCount(72, 20, 0)).toBe(1);
  });
});
