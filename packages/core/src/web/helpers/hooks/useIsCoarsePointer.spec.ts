import { act, renderHook } from '@testing-library/react';

import useIsCoarsePointer from './useIsCoarsePointer';

describe('test useIsCoarsePointer', () => {
  const originalMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  test('follows the coarse pointer media query', () => {
    let listener: () => void = () => {};
    const mql = {
      addEventListener: jest.fn((_: string, cb: () => void) => {
        listener = cb;
      }),
      matches: false,
      removeEventListener: jest.fn(),
    };

    window.matchMedia = jest.fn().mockReturnValue(mql);

    const { result, unmount } = renderHook(() => useIsCoarsePointer());

    expect(window.matchMedia).toHaveBeenCalledWith('(pointer: coarse)');
    expect(result.current).toBe(false);

    mql.matches = true;
    act(() => listener());
    expect(result.current).toBe(true);

    unmount();
    expect(mql.removeEventListener).toHaveBeenCalledWith('change', listener);
  });
});
