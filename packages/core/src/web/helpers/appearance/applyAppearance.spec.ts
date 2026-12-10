import communicator from '@core/implementations/communicator';

import {
  applyAppearanceToDocument,
  getTitlebarColor,
  notifyNativeAppearance,
  TOKEN_STYLE_ID,
  toNativeAppearance,
} from './applyAppearance';

describe('applyAppearance', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    document.getElementById(TOKEN_STYLE_ID)?.remove();
    document.documentElement.removeAttribute('data-appearance');
    document.documentElement.style.colorScheme = '';
    document.head.innerHTML = '<meta name="theme-color" content="#333333" /><style id="app">.a{}</style>';
  });

  test('puts the palette on <html> with the generated custom properties, once, ahead of app styles', () => {
    applyAppearanceToDocument('dark');
    applyAppearanceToDocument('light');
    applyAppearanceToDocument('dark');

    const styles = document.querySelectorAll(`#${TOKEN_STYLE_ID}`);

    expect(styles).toHaveLength(1);
    expect(document.head.firstElementChild).toBe(styles[0]);
    expect(styles[0].textContent).toContain('--bs-surface-app: #181b20;');
    expect(document.documentElement.getAttribute('data-appearance')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#171a1e');
  });

  test('light keeps the browser chrome colour of today', () => {
    applyAppearanceToDocument('light');

    expect(document.documentElement.getAttribute('data-appearance')).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#333333');
  });

  test('tells the desktop main process the choice and palette only while the development setting is on', () => {
    const enabled = { choice: 'system', effective: 'dark', isEnabled: true, systemPrefersDark: true } as const;
    const disabled = { ...enabled, effective: 'light', isEnabled: false } as const;

    expect(toNativeAppearance(enabled)).toEqual({ choice: 'system', effective: 'dark' });
    expect(toNativeAppearance(disabled)).toBeNull();

    notifyNativeAppearance(enabled);
    notifyNativeAppearance(disabled);
    expect(communicator.send).toHaveBeenNthCalledWith(1, 'set-appearance', { choice: 'system', effective: 'dark' });
    expect(communicator.send).toHaveBeenNthCalledWith(2, 'set-appearance', null);
  });

  test('recolours the Windows title bar only while the development setting is on', () => {
    expect(getTitlebarColor({ choice: 'dark', effective: 'dark', isEnabled: true, systemPrefersDark: false })).toBe(
      '#171a1e',
    );
    expect(getTitlebarColor({ choice: 'dark', effective: 'light', isEnabled: false, systemPrefersDark: false })).toBe(
      null,
    );
  });
});
