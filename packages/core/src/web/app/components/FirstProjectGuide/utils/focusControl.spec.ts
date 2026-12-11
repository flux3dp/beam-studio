import { act, renderHook } from '@testing-library/react';

import { isControlAvailable, useControlAvailable } from './focusControl';

describe('whether an editor control can be used', () => {
  let button: HTMLButtonElement;

  beforeEach(() => {
    button = document.createElement('button');
    button.id = 'topbar-go';
    document.body.appendChild(button);
  });

  afterEach(() => button.remove());

  test('an enabled control can', () => {
    expect(isControlAvailable('topbar-go')).toBe(true);
  });

  test.each([
    ['missing', () => button.remove()],
    ['disabled', () => (button.disabled = true)],
    ['aria-disabled', () => button.setAttribute('aria-disabled', 'true')],
    ['busy', () => button.setAttribute('aria-busy', 'true')],
  ])('a %s control cannot', (_name, change) => {
    change();
    expect(isControlAvailable('topbar-go')).toBe(false);
  });

  test('the hook follows the control while it watches', () => {
    jest.useFakeTimers();

    const { result } = renderHook(() => useControlAvailable('topbar-go'));

    expect(result.current).toBe(true);
    button.setAttribute('aria-disabled', 'true');
    act(() => jest.advanceTimersByTime(600));
    expect(result.current).toBe(false);
    jest.useRealTimers();
  });
});
