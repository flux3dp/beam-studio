jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));
jest.mock('@core/helpers/system-helper', () => ({ isMac: () => false }));

import shortcuts, { isFocusingOnInputs } from './shortcuts';

test.each(['slider', 'radio'])('a %s keeps its navigation keys while document history shortcuts still work', (role) => {
  const control = document.createElement(role === 'slider' ? 'div' : 'input');
  const input = document.createElement('input');
  const history = jest.fn();
  const navigation = jest.fn();
  const clearHistory = shortcuts.on(['Fnkey+z', 'Shift+Fnkey+z', 'Fnkey+y', 'Meta+z'], history);
  const clearNavigation = shortcuts.on(['ArrowLeft', 'z'], navigation);
  const press = (...keys: string[]) => {
    for (const key of keys) window.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: keys.includes('Meta') }));
    for (const key of keys.reverse()) window.dispatchEvent(new KeyboardEvent('keyup', { key }));
  };

  control.tabIndex = 0;

  if (role === 'slider') control.setAttribute('role', role);
  else control.setAttribute('type', role);

  document.body.append(control, input);

  try {
    control.focus();
    expect(isFocusingOnInputs()).toBe(true);
    expect(isFocusingOnInputs({ allowHistory: true })).toBe(false);
    press('ArrowLeft');
    press('z');
    press('Control', 'z');
    press('Control', 'Shift', 'z');
    press('Control', 'y');
    press('Meta', 'z');
    expect(navigation).not.toHaveBeenCalled();
    expect(history).toHaveBeenCalledTimes(4);
    input.focus();
    press('Control', 'z');
    expect(history).toHaveBeenCalledTimes(4);
  } finally {
    clearHistory();
    clearNavigation();
    control.remove();
    input.remove();
  }
});
