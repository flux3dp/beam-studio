import React from 'react';

import { act, fireEvent, render } from '@testing-library/react';

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import KeyboardShapeHint, { KEYBOARD_SHAPE_HINT_ID } from './KeyboardShapeHint';
import { useKeyboardShapeHintStore } from './keyboardShapeHintStore';

describe('KeyboardShapeHint', () => {
  let workarea: HTMLElement;
  let matchesSpy: jest.SpyInstance;
  let isKeyboardFocus = true;

  const renderHint = () => {
    const { container } = render(<KeyboardShapeHint />);

    return container.querySelector(`#${KEYBOARD_SHAPE_HINT_ID}`)!;
  };

  beforeEach(() => {
    document.body.innerHTML = '<div id="workarea" tabindex="0"></div><button type="button">elsewhere</button>';
    workarea = document.getElementById('workarea')!;
    isKeyboardFocus = true;
    // jsdom does not tell keyboard focus from pointer focus
    matchesSpy = jest.spyOn(Element.prototype, 'matches').mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      if (selector === ':focus-visible') return isKeyboardFocus && document.activeElement === this;

      return false;
    });
    useCanvasStore.setState({ mouseMode: 'select' });
  });

  afterEach(() => {
    matchesSpy.mockRestore();
  });

  it('holds the hint text for the canvas description, drawn only on keyboard focus', () => {
    const hint = renderHint();

    expect(hint).toHaveTextContent('M for Rectangle, C for Oval. Press Enter to add the shape.');
    expect(hint).toHaveAttribute('aria-hidden', 'true');
    expect(hint).not.toHaveClass('shown');

    act(() => workarea.focus());
    expect(hint).toHaveClass('shown');

    act(() => workarea.blur());
    expect(hint).not.toHaveClass('shown');
  });

  it('is not drawn when the canvas is focused by a pointer', () => {
    isKeyboardFocus = false;

    const hint = renderHint();

    act(() => workarea.focus());
    expect(hint).not.toHaveClass('shown');
  });

  it.each(['rect', 'ellipse'] as const)('stays with the %s tool and goes with the others', (mouseMode) => {
    const hint = renderHint();

    act(() => workarea.focus());
    act(() => useCanvasStore.setState({ mouseMode }));
    expect(hint).toHaveClass('shown');
    act(() => useCanvasStore.setState({ mouseMode: 'path' }));
    expect(hint).not.toHaveClass('shown');
  });

  it('is put away by Esc until the canvas is focused again', () => {
    const hint = renderHint();

    act(() => workarea.focus());
    fireEvent.keyDown(workarea, { key: 'Escape' });
    expect(hint).not.toHaveClass('shown');

    act(() => document.querySelector('button')!.focus());
    act(() => workarea.focus());
    expect(hint).toHaveClass('shown');
  });

  it('tells the fresh-document hint when it is drawn, so that one steps aside', () => {
    const { unmount } = render(<KeyboardShapeHint />);
    const isShown = () => useKeyboardShapeHintStore.getState().isShown;

    expect(isShown()).toBe(false);
    act(() => workarea.focus());
    expect(isShown()).toBe(true);
    // Esc puts the keyboard hint away and gives the spot back, focus stays on the canvas
    fireEvent.keyDown(workarea, { key: 'Escape' });
    expect(isShown()).toBe(false);
    expect(document.activeElement).toBe(workarea);

    act(() => document.querySelector('button')!.focus());
    act(() => workarea.focus());
    expect(isShown()).toBe(true);
    unmount();
    expect(isShown()).toBe(false);
  });
});
