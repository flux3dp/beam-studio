import { act, renderHook } from '@testing-library/react';

import useScrollEdges from './useScrollEdges';

let resizeCallback: (() => void) | undefined;
const mockObserve = jest.fn();
const mockDisconnect = jest.fn();

class MockResizeObserver {
  constructor(callback: () => void) {
    resizeCallback = callback;
  }

  disconnect = mockDisconnect;
  observe = mockObserve;
}

const makeElement = ({ clientHeight, scrollHeight, scrollTop }: Record<string, number>) => {
  const element = document.createElement('div');

  element.appendChild(document.createElement('button'));
  element.appendChild(document.createElement('button'));
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: scrollHeight });
  element.scrollTop = scrollTop;

  return element;
};

describe('test useScrollEdges', () => {
  const originalResizeObserver = global.ResizeObserver;

  beforeEach(() => {
    jest.clearAllMocks();
    resizeCallback = undefined;
    global.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
  });

  afterAll(() => {
    global.ResizeObserver = originalResizeObserver;
  });

  it('reports no edges when everything fits', () => {
    const element = makeElement({ clientHeight: 500, scrollHeight: 500, scrollTop: 0 });
    const { result } = renderHook(() => useScrollEdges({ current: element }));

    expect(result.current).toEqual({ bottom: false, top: false });
  });

  it('follows the scroll position: bottom at the start, both mid-way, top at the end', () => {
    const element = makeElement({ clientHeight: 300, scrollHeight: 500, scrollTop: 0 });
    const { result } = renderHook(() => useScrollEdges({ current: element }));

    expect(result.current).toEqual({ bottom: true, top: false });

    act(() => {
      element.scrollTop = 100;
      element.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toEqual({ bottom: true, top: true });

    act(() => {
      element.scrollTop = 200;
      element.dispatchEvent(new Event('scroll'));
    });
    expect(result.current).toEqual({ bottom: false, top: true });
  });

  it('observes the element and its children and re-evaluates on resize', () => {
    const element = makeElement({ clientHeight: 300, scrollHeight: 500, scrollTop: 0 });
    const { result, unmount } = renderHook(() => useScrollEdges({ current: element }));

    expect(mockObserve).toHaveBeenCalledWith(element);
    expect(mockObserve).toHaveBeenCalledWith(element.children[0]);
    expect(mockObserve).toHaveBeenCalledWith(element.children[1]);

    // the window grew tall enough for every button
    Object.defineProperty(element, 'clientHeight', { configurable: true, value: 500 });
    act(() => resizeCallback?.());
    expect(result.current).toEqual({ bottom: false, top: false });

    unmount();
    expect(mockDisconnect).toHaveBeenCalled();
  });
});
