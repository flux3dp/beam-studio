/**
 * The web entry reads the saved appearance before React loads (apps/web/src/index.html, script
 * #appearance-bootstrap) and colours the loading placeholder (apps/web/src/assets/styles/loading.css). Both
 * are plain mirrors of this folder and the token manifest; these tests keep them in step.
 */
import fs from 'fs';
import path from 'path';

import { getRoleColor } from '@core/helpers/designTokens';

import { resolveAppearance } from './resolveAppearance';

const repoRoot = path.resolve(__dirname, '../../../../../..');
const html = fs.readFileSync(path.join(repoRoot, 'apps/web/src/index.html'), 'utf8');
const loadingCss = fs.readFileSync(path.join(repoRoot, 'apps/web/src/assets/styles/loading.css'), 'utf8');
const bootstrap = /<script id="appearance-bootstrap">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

const originalMatchMedia = window.matchMedia;

const run = ({ dev, stored, systemDark }: { dev?: string; stored?: string; systemDark?: boolean }) => {
  window.localStorage.clear();

  if (dev !== undefined) window.localStorage.setItem('appearance-dev', dev);

  if (stored !== undefined) window.localStorage.setItem('appearance', stored);

  window.matchMedia = (systemDark === undefined
    ? undefined
    : jest.fn(() => ({ matches: systemDark }))) as unknown as typeof window.matchMedia;
  document.documentElement.removeAttribute('data-appearance');
  document.documentElement.style.colorScheme = '';
  document.head.innerHTML = '<meta name="theme-color" content="#333333" />';

  new Function(bootstrap)();

  return {
    attribute: document.documentElement.getAttribute('data-appearance'),
    colorScheme: document.documentElement.style.colorScheme,
    themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
  };
};

describe('web pre-paint appearance bootstrap', () => {
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    window.localStorage.clear();
    jest.restoreAllMocks();
  });

  test('is in the entry page, ahead of the loading stylesheet', () => {
    expect(bootstrap).toContain("localStorage.getItem('appearance-dev')");
    expect(html.indexOf('appearance-bootstrap')).toBeLessThan(html.indexOf('/styles/loading.css'));
  });

  test('without the development setting it changes nothing, whatever is saved', () => {
    expect(run({ stored: '"dark"', systemDark: true })).toEqual({
      attribute: null,
      colorScheme: '',
      themeColor: '#333333',
    });
    expect(run({ dev: 'false', stored: '"dark"', systemDark: true }).attribute).toBeNull();
  });

  test.each([
    [undefined, true],
    [undefined, false],
    [undefined, undefined],
    ['"system"', true],
    ['"light"', true],
    ['"dark"', false],
    ['dark', false],
    ['"sepia"', true],
    ['{', true],
  ])('saved %s with system dark %s resolves as the app does', (stored, systemDark) => {
    const { effective } = resolveAppearance({
      isEnabled: true,
      stored:
        stored === undefined
          ? null
          : (() => {
              try {
                return JSON.parse(stored);
              } catch {
                return stored;
              }
            })(),
      systemPrefersDark: systemDark,
    });

    expect(run({ dev: 'true', stored, systemDark })).toEqual({
      attribute: effective,
      colorScheme: effective,
      themeColor: getRoleColor('chrome', effective),
    });
  });

  test('unreadable storage leaves today’s appearance', () => {
    document.documentElement.removeAttribute('data-appearance');
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(() => new Function(bootstrap)()).not.toThrow();
    expect(document.documentElement.hasAttribute('data-appearance')).toBe(false);
  });

  test('the dark loading placeholder uses the app surface and text of the manifest', () => {
    const darkRules = loadingCss.slice(loadingCss.indexOf("html[data-appearance='dark']"));

    expect(darkRules).toContain(`background-color: ${getRoleColor('surface-app', 'dark')};`);
    expect(darkRules).toContain(`color: ${getRoleColor('text', 'dark')};`);
    expect(darkRules).toContain(`.boot {\n  --boot-ink: ${getRoleColor('text', 'dark')};`);
    expect(darkRules).toContain(`--boot-muted: ${getRoleColor('text-secondary', 'dark')};`);
    // the light placeholder is untouched
    expect(loadingCss.slice(0, loadingCss.indexOf("html[data-appearance='dark']"))).not.toContain('data-appearance');
  });
});
