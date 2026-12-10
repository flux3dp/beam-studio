import React from 'react';
import { act, render, waitFor } from '@testing-library/react';

import { useWebToolbarLayout } from './useWebToolbarLayout';

test('observes the row and both ends, coalesces resize events and cancels outstanding work', () => {
  const original = window.ResizeObserver;
  const observe = jest.fn();
  const disconnect = jest.fn();
  let resize: () => void;

  window.ResizeObserver = jest.fn().mockImplementation((callback) => {
    resize = callback;

    return { disconnect, observe };
  });

  const frame = jest.spyOn(window, 'requestAnimationFrame').mockReturnValue(42);
  const cancel = jest.spyOn(window, 'cancelAnimationFrame');

  function Row() {
    const { bar, left, machines } = useWebToolbarLayout(true, false, null);

    return (
      <div ref={bar}>
        <div ref={left} />
        <div ref={machines} />
      </div>
    );
  }

  try {
    const { unmount } = render(<Row />);

    expect(observe).toHaveBeenCalledTimes(3);
    act(() => {
      resize();
      resize();
    });
    expect(frame).toHaveBeenCalledTimes(1);
    unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledWith(42);
  } finally {
    jest.restoreAllMocks();
    window.ResizeObserver = original;
  }
});

test('positions the rendered filename from measured key edges after content and width changes', async () => {
  // jsdom has no layout. Supply the intrinsic boxes of the same controls in the live row and sizing copy.
  const rect = (left: number, width: number) => ({ left, right: left + width, width }) as DOMRect;
  const bounds = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const row = this.closest<HTMLElement>('[data-width]');
    const width = Number(row?.dataset.width);

    if (this === row) return rect(0, width);

    if (this.matches('[data-left-key]')) return rect(188, 32);

    if (this.matches('[data-machine-key]')) return rect(width - (row?.dataset.machineIcon === 'true' ? 220 : 340), 32);

    if (this.matches('[data-machine-name]')) return rect(0, 100);

    if (this.matches('[data-title-text]')) return rect(0, (this.textContent?.length ?? 0) * 10);

    if (this.matches('[data-document-name]')) return rect(0, (this.textContent?.length ?? 0) * 10 + 6);

    return rect(0, 0);
  });

  function Row({ name, width }: { name: string; width: number }) {
    const layout = useWebToolbarLayout(true, false, null);

    return (
      <div
        data-machine-icon={layout.machineWidth === 0}
        data-testid="row"
        data-width={width}
        ref={layout.bar}
        style={layout.style}
      >
        <div ref={layout.left}>
          <button data-left-key="" type="button" />
        </div>
        <div data-document-name={name}>
          <span data-title-text="">{layout.fitted?.visible ?? name}</span>
        </div>
        <div ref={layout.machines}>
          <button data-machine-key="" type="button">
            <span data-machine-name="">Device</span>
          </button>
        </div>
      </div>
    );
  }

  try {
    const { getByTestId, rerender } = render(<Row name="ABC" width={1024} />);
    const row = getByTestId('row');

    expect(row.style.getPropertyValue('--title-x')).toBe('494px');
    rerender(<Row name="abcdefghijklmnop" width={601} />);
    await waitFor(() => expect(row).toHaveAttribute('data-machine-icon', 'true'));
    expect(row.querySelector('[data-title-text]')).toHaveTextContent('abcdefghijk…');
    expect(row.style.getPropertyValue('--title-x')).toBe('237.5px');
    expect(document.querySelectorAll('[data-width]')).toHaveLength(1);
  } finally {
    bounds.mockRestore();
  }
});
