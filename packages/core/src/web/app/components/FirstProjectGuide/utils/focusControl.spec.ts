import { handOffTo, HIGHLIGHT_CLASS, isControlAvailable } from './focusControl';

describe('handing focus to an editor control', () => {
  let button: HTMLButtonElement;

  beforeEach(() => {
    button = document.createElement('button');
    button.id = 'topbar-go';
    button.onclick = jest.fn();
    document.body.appendChild(button);
  });

  afterEach(() => button.remove());

  test('focuses and rings an available control without pressing it', () => {
    expect(handOffTo('topbar-go')).toBe(true);
    expect(button).toHaveFocus();
    expect(button).toHaveClass(HIGHLIGHT_CLASS);
    expect(button.onclick).not.toHaveBeenCalled();
  });

  test.each([
    ['missing', () => button.remove()],
    ['disabled', () => (button.disabled = true)],
    ['aria-disabled', () => button.setAttribute('aria-disabled', 'true')],
    ['busy', () => button.setAttribute('aria-busy', 'true')],
  ])('a %s control is an unsuccessful hand-off and keeps its focus elsewhere', (_name, change) => {
    change();
    expect(isControlAvailable('topbar-go')).toBe(false);
    expect(handOffTo('topbar-go')).toBe(false);
    expect(button).not.toHaveFocus();
  });
});
