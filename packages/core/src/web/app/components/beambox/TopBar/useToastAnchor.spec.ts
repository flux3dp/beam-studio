import { act, renderHook } from '@testing-library/react';

import useToastAnchor from './useToastAnchor';

describe('useToastAnchor', () => {
  it('tracks the visible bottom of the editor bar and restores the page fallback on unmount', () => {
    jest.useFakeTimers();

    const originalObserver = window.ResizeObserver;
    const originalTitlebar = window.titlebar;
    const titlebarElement = document.createElement('div');
    const observe = jest.fn();
    const disconnect = jest.fn();
    let notifyResize: () => void;

    window.titlebar = { titlebarElement };
    window.ResizeObserver = jest.fn().mockImplementation((callback) => {
      notifyResize = callback;

      return { disconnect, observe };
    });

    const bar = document.createElement('div');
    const ref = { current: bar };
    const anchor = () => document.documentElement.style.getPropertyValue('--toast-top-anchor');
    const rect = jest.spyOn(bar, 'getBoundingClientRect');
    const setBottom = (bottom: number) => rect.mockReturnValue({ bottom } as DOMRect);

    try {
      setBottom(70);

      const { unmount } = renderHook(() => useToastAnchor(ref));

      expect(anchor()).toBe('70px');
      expect(observe.mock.calls).toEqual([[bar], [titlebarElement]]);

      setBottom(45);
      act(() => {
        notifyResize();
        jest.runOnlyPendingTimers();
      });
      expect(anchor()).toBe('45px');

      setBottom(40);
      act(() => {
        document.dispatchEvent(new Event('fullscreenchange'));
        jest.runOnlyPendingTimers();
      });
      expect(anchor()).toBe('40px');

      setBottom(60);
      act(() => {
        window.dispatchEvent(new Event('resize'));
        jest.runOnlyPendingTimers();
      });
      expect(anchor()).toBe('60px');

      window.dispatchEvent(new Event('resize'));
      unmount();
      jest.runOnlyPendingTimers();
      expect(anchor()).toBe('');
      expect(disconnect).toHaveBeenCalled();
    } finally {
      window.ResizeObserver = originalObserver;
      window.titlebar = originalTitlebar;
      jest.useRealTimers();
    }
  });
});
