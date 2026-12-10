jest.mock('@core/helpers/system-helper', () => ({ isMac: () => false }));
jest.mock('@core/app/stores/screenStore', () => ({ isMobile: () => false }));

import shortcuts from '@core/helpers/shortcuts';

import { menuItems } from './menuItems';

/** Register every menu shortcut the way apps/web/src/shortcuts.ts does */
const registerMenuShortcuts = (onMenuClick: (id: string) => void) =>
  Object.values(menuItems).map(({ action, shortcut, splitKey }) =>
    shortcuts.on(shortcut, () => onMenuClick(action), { splitKey }),
  );

const pressCtrl = (key: string) => {
  const down = new KeyboardEvent('keydown', { cancelable: true, ctrlKey: true, key });

  window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'Control' }));
  window.dispatchEvent(down);
  window.dispatchEvent(new KeyboardEvent('keyup', { key }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Control' }));

  return down;
};

describe('File menu shortcuts', () => {
  const onMenuClick = jest.fn();
  let unregisters: Array<() => void> = [];

  beforeEach(() => {
    onMenuClick.mockReset();
    unregisters = registerMenuShortcuts(onMenuClick);
  });

  afterEach(() => {
    unregisters.forEach((unregister) => unregister());
    (document.activeElement as HTMLElement | null)?.blur();
    document.body.innerHTML = '';
  });

  it('shows Open and Import with their shortcuts', () => {
    expect(menuItems.open).toMatchObject({ action: 'OPEN', representation: 'Ctrl+O', shortcut: ['Fnkey+o'] });
    expect(menuItems.import).toMatchObject({ action: 'IMPORT', representation: 'Ctrl+I', shortcut: ['Fnkey+i'] });
  });

  it('emits OPEN once for Ctrl+O and keeps the browser from handling it', () => {
    const event = pressCtrl('o');

    expect(onMenuClick).toHaveBeenCalledTimes(1);
    expect(onMenuClick).toHaveBeenCalledWith('OPEN');
    expect(event.defaultPrevented).toBe(true);
  });

  it('emits IMPORT once for Ctrl+I', () => {
    const event = pressCtrl('i');

    expect(onMenuClick).toHaveBeenCalledTimes(1);
    expect(onMenuClick).toHaveBeenCalledWith('IMPORT');
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves the chord alone while typing in an input', () => {
    const input = document.createElement('input');

    document.body.append(input);
    input.focus();

    pressCtrl('o');
    pressCtrl('i');

    expect(onMenuClick).not.toHaveBeenCalled();
  });

  it('does not fire while a modal has its own shortcut scope', () => {
    const exitScope = shortcuts.enterScope();

    pressCtrl('i');
    exitScope();

    expect(onMenuClick).not.toHaveBeenCalled();
  });
});
