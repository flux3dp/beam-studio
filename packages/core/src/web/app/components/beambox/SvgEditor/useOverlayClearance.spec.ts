import { scrollToReveal } from './useOverlayClearance';

jest.mock('@core/app/svgedit/workarea', () => ({ getCanvasViewport: jest.fn() }));

describe('scrollToReveal', () => {
  test('nothing to do when the range is already inside the space', () => {
    expect(scrollToReveal(120, 180, 100, 400)).toBe(0);
    expect(scrollToReveal(100, 400, 100, 400)).toBe(0);
  });

  test('scrolls by as much as the range sticks out, at either end', () => {
    // a pill grew over the bottom 30 px of the selection
    expect(scrollToReveal(300, 430, 100, 400)).toBe(30);
    expect(scrollToReveal(80, 150, 100, 400)).toBe(-20);
  });

  test('a range longer than the space: only its centre is brought in', () => {
    expect(scrollToReveal(0, 600, 100, 400)).toBe(0);
    expect(scrollToReveal(300, 900, 100, 400)).toBe(200);
  });

  test('no space at all: leaves the scroll alone', () => {
    expect(scrollToReveal(0, 100, 200, 200)).toBe(0);
  });
});
