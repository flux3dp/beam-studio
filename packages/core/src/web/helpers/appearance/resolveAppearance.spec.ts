import {
  parseAppearanceChoice,
  parseStoredValue,
  readAppearanceChoice,
  resolveAppearance,
  resolveEffectiveAppearance,
} from './resolveAppearance';

describe('resolveAppearance', () => {
  test('reads a saved choice; absent, unreadable or unknown values mean System', () => {
    expect(parseAppearanceChoice('dark')).toBe('dark');
    expect(parseAppearanceChoice('light')).toBe('light');
    expect(parseAppearanceChoice('system')).toBe('system');
    [undefined, null, '', 'Dark', 'sepia', 1, {}, true].forEach((value) => {
      expect(parseAppearanceChoice(value)).toBeNull();
      expect(readAppearanceChoice(value)).toBe('system');
    });
  });

  test('an explicit choice ignores the system; System follows it; no system signal resolves to Light', () => {
    expect(resolveEffectiveAppearance('light', true)).toBe('light');
    expect(resolveEffectiveAppearance('dark', false)).toBe('dark');
    expect(resolveEffectiveAppearance('dark', undefined)).toBe('dark');
    expect(resolveEffectiveAppearance('system', true)).toBe('dark');
    expect(resolveEffectiveAppearance('system', false)).toBe('light');
    expect(resolveEffectiveAppearance('system', undefined)).toBe('light');
  });

  test('with the development setting off the palette stays light and the saved choice is kept', () => {
    expect(resolveAppearance({ isEnabled: false, stored: 'dark', systemPrefersDark: true })).toEqual({
      choice: 'dark',
      effective: 'light',
      isEnabled: false,
      systemPrefersDark: true,
    });
  });

  test('with the development setting on the saved choice decides', () => {
    expect(resolveAppearance({ isEnabled: true, stored: 'dark', systemPrefersDark: false }).effective).toBe('dark');
    expect(resolveAppearance({ isEnabled: true, stored: null, systemPrefersDark: true })).toEqual({
      choice: 'system',
      effective: 'dark',
      isEnabled: true,
      systemPrefersDark: true,
    });
    expect(resolveAppearance({ isEnabled: true, stored: 'bogus', systemPrefersDark: undefined }).effective).toBe(
      'light',
    );
  });

  test('parses web storage values written as JSON or as a bare string', () => {
    expect(parseStoredValue('"dark"')).toBe('dark');
    expect(parseStoredValue('dark')).toBe('dark');
    expect(parseStoredValue(null)).toBeNull();
    expect(parseStoredValue('{')).toBe('{');
  });
});
