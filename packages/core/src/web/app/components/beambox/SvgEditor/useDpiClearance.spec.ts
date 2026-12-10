import { getDpiBottom } from './useDpiClearance';

jest.mock('@core/app/svgedit/workarea', () => ({ getCanvasViewport: jest.fn() }));

describe('getDpiBottom', () => {
  const dpi = { height: 20, width: 100 };
  const rowWidth = 260;
  const stackWidth = 146;

  test('centres the readout against the lowest control when both widths fit', () => {
    expect(getDpiBottom(368, dpi, rowWidth, 40)).toBe(10);
    expect(getDpiBottom(254, dpi, stackWidth, 44)).toBe(12);
  });

  test('leaves the readout in its own flex row when one more pixel would collide', () => {
    expect(getDpiBottom(367, dpi, rowWidth, 40)).toBe(0);
    expect(getDpiBottom(253, dpi, stackWidth, 44)).toBe(0);
  });
});
