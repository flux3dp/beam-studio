import { act, renderHook } from '@testing-library/react';

import useCanvasPointPicker from './useCanvasPointPicker';

// jsdom has no DOMPoint; a translation by (-100, -50) then a scale by 10 stands in for the inverse canvas matrix
class MockDOMPoint {
  constructor(
    public x: number,
    public y: number,
  ) {}

  matrixTransform() {
    return { x: (this.x - 100) * 10, y: (this.y - 50) * 10 };
  }
}

const firePointerDown = (target: EventTarget, clientX: number, clientY: number, button = 0) => {
  const event = new MouseEvent('pointerdown', { bubbles: true, button, cancelable: true, clientX, clientY });

  act(() => {
    target.dispatchEvent(event);
  });

  return event;
};

describe('useCanvasPointPicker', () => {
  let workarea: HTMLDivElement;
  let svgcontent: SVGSVGElement;
  let dialog: HTMLDivElement;

  beforeAll(() => {
    (globalThis as any).DOMPoint = MockDOMPoint;
  });

  beforeEach(() => {
    workarea = document.createElement('div');
    workarea.id = 'workarea';
    workarea.getBoundingClientRect = () => ({ bottom: 600, left: 100, right: 900, top: 50 }) as DOMRect;
    svgcontent = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgcontent.id = 'svgcontent';
    (svgcontent as any).getScreenCTM = () => ({ inverse: () => ({}) });
    workarea.appendChild(svgcontent);
    dialog = document.createElement('div');
    dialog.className = 'ant-modal-content';
    document.body.append(workarea, dialog);
  });

  afterEach(() => {
    workarea.remove();
    dialog.remove();
  });

  test('takes the next click on the canvas as the point and stops picking', () => {
    const onPick = jest.fn();
    const { result } = renderHook(() => useCanvasPointPicker(onPick));

    act(() => result.current.startPicking());
    expect(result.current.isPicking).toBe(true);

    const event = firePointerDown(document.body, 300, 150);

    expect(onPick).toHaveBeenCalledWith({ x: 2000, y: 1000 });
    expect(event.defaultPrevented).toBe(true);
    expect(result.current.isPicking).toBe(false);
  });

  test('ignores clicks in a dialog, outside the canvas and with another button', () => {
    const onPick = jest.fn();
    const { result } = renderHook(() => useCanvasPointPicker(onPick));

    act(() => result.current.startPicking());
    firePointerDown(dialog, 300, 150);
    firePointerDown(document.body, 950, 150);
    firePointerDown(document.body, 300, 150, 2);

    expect(onPick).not.toHaveBeenCalled();
    expect(result.current.isPicking).toBe(true);
  });

  test('Esc stops picking and does not reach other handlers', () => {
    const onPick = jest.fn();
    const onKeyDown = jest.fn();
    const { result } = renderHook(() => useCanvasPointPicker(onPick));

    document.body.addEventListener('keydown', onKeyDown);
    act(() => result.current.startPicking());
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    });

    expect(result.current.isPicking).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();

    // not picking any more: clicks and Esc pass through
    firePointerDown(document.body, 300, 150);
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    });
    expect(onPick).not.toHaveBeenCalled();
    expect(onKeyDown).toHaveBeenCalledTimes(1);
    document.body.removeEventListener('keydown', onKeyDown);
  });

  test('stops listening when unmounted', () => {
    const onPick = jest.fn();
    const { result, unmount } = renderHook(() => useCanvasPointPicker(onPick));

    act(() => result.current.startPicking());
    unmount();
    firePointerDown(document.body, 300, 150);

    expect(onPick).not.toHaveBeenCalled();
  });
});
