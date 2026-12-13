import { prepareDividedPaths, remapDividedPath } from './preparePaths';

const matrix = { a: 2.5, b: 0, c: 0, d: 2, e: 5, f: -3 };
const transformPoint = (x: number, y: number, m: typeof matrix) => ({ x: m.a * x + m.e, y: m.d * y + m.f });

describe('preparing divided paths', () => {
  it('maps control points and adds exactly one return segment to each open contour before closure', () => {
    const d = 'M0 0L2 3C4 1 6 2 8 3ZM2 2L6 6L2 2z';

    expect(remapDividedPath(d, matrix, transformPoint)).toBe('M5,-3 L10,3 C15,-1 20,1 25,3 L5,-3 zM10,1 L20,9 L10,1 z');
  });

  it('keeps an open line open, including implicit line commands', () => {
    expect(remapDividedPath('M2,-1 4,1 6,0', matrix, transformPoint)).toBe('M10,-5 L15,-1 L20,-3 ');
  });

  it.each(['M0 0l10 0', 'M0 0A2 2 0 0 0 4 0', 'M0 0L1.234567 1', 'M2 3L4', 'M1 2L3 4M1 2'])(
    'defers %s to the full editor conversion',
    (d) => {
      expect(remapDividedPath(d, matrix, transformPoint)).toBeNull();
    },
  );

  it.each([{ a: -1 }, { b: 0.3 }, { c: -2 }, { a: 1, d: 1 }])('defers transform %p', (entries) => {
    expect(remapDividedPath('M0 0L2 3', { ...matrix, ...entries }, transformPoint)).toBeNull();
  });

  it('stops between batches when the original document is replaced', async () => {
    const doc = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg"><path/><path/></svg>',
      'image/svg+xml',
    );
    const fallback = jest.fn();
    const time = jest.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(20);

    try {
      await prepareDividedPaths(doc.getElementsByTagName('path'), fallback, () => false, transformPoint);
      expect(fallback).toHaveBeenCalledTimes(1);
    } finally {
      time.mockRestore();
    }
  });
});
