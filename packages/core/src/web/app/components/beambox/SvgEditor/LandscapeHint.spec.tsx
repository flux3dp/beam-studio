import React from 'react';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { CanvasMode } from '@core/app/constants/canvasMode';

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());

const mockCanvasState = { mode: CanvasMode.Draw };

jest.mock('@core/app/stores/canvas/canvasStore', () => ({
  useCanvasStore: (selector: (state: typeof mockCanvasState) => unknown) => selector(mockCanvasState),
}));

import LandscapeHint, { SHOWN_KEY } from './LandscapeHint';

const HINT = 'Swipe up on the left toolbar for more tools, or turn your phone upright to use the bottom toolbar.';

let mediaMatches = true;
let changeListeners: Array<() => void> = [];

const setMediaMatches = (value: boolean) => {
  mediaMatches = value;
  act(() => changeListeners.forEach((listener) => listener()));
};

describe('LandscapeHint', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sessionStorage.clear();
    document.body.innerHTML = '';
    mockIsWeb.mockReturnValue(true);
    mockCanvasState.mode = CanvasMode.Draw;
    mediaMatches = true;
    changeListeners = [];
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      addEventListener: (_: string, listener: () => void) => changeListeners.push(listener),
      get matches() {
        return mediaMatches;
      },
      media: query,
      removeEventListener: (_: string, listener: () => void) => {
        changeListeners = changeListeners.filter((l) => l !== listener);
      },
    }));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('shows once on a short landscape touchscreen in Draw mode and remembers it for the tab', () => {
    render(<LandscapeHint />);

    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(sessionStorage.getItem(SHOWN_KEY)).toBe('1');
  });

  test('is not shown again once the tab has shown it', () => {
    sessionStorage.setItem(SHOWN_KEY, '1');
    render(<LandscapeHint />);

    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  test('is not shown when the query does not match or outside Draw mode', () => {
    mediaMatches = false;

    const { unmount } = render(<LandscapeHint />);

    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    unmount();

    mediaMatches = true;
    mockCanvasState.mode = CanvasMode.PathPreview;
    render(<LandscapeHint />);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(sessionStorage.getItem(SHOWN_KEY)).toBeNull();
  });

  test('waits while a dialog is open and shows once it is gone', () => {
    const wrap = document.createElement('div');

    wrap.className = 'ant-modal-wrap';
    document.body.appendChild(wrap);

    render(<LandscapeHint />);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(sessionStorage.getItem(SHOWN_KEY)).toBeNull();

    act(() => jest.advanceTimersByTime(1000));
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    wrap.remove();
    act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(sessionStorage.getItem(SHOWN_KEY)).toBe('1');
  });

  test('hides for good when the query stops matching', () => {
    render(<LandscapeHint />);
    expect(screen.getByText(HINT)).toBeInTheDocument();

    setMediaMatches(false);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();

    setMediaMatches(true);
    act(() => jest.advanceTimersByTime(2000));
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  test('closes from its Close button', () => {
    render(<LandscapeHint />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  test('renders nothing outside the web version', () => {
    mockIsWeb.mockReturnValue(false);

    const { container } = render(<LandscapeHint />);

    expect(container).toBeEmptyDOMElement();
  });
});
