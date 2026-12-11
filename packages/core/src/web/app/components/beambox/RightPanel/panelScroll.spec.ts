/**
 * The docked right panels sit in dockview's view box, which is positioned and scrolls (overflow: auto).
 * Anything absolutely positioned in a panel without a positioned ancestor in between (the help buttons'
 * screen-reader text, for one) escapes every overflow box of the panel and makes that outer view scroll:
 * the tabs, the layer list and the parameters slide up together over the dock's grey background. These
 * tests compile the panels' styles and check that every box that scrolls in a panel is also the
 * containing block of what is positioned inside it, and that the split layer panel fills its height
 * with its two scroll areas only.
 */
import path from 'path';
import { pathToFileURL } from 'url';

const coreWebDir = path.resolve(__dirname, '../../../..');
const repoRoot = path.resolve(coreWebDir, '../../../..');

// The Sass compiler the apps build with, as in designTokens/parity.spec.ts: its Node build, which
// reads files (under jsdom the package's export conditions would pick the browser build).
const sassDir = path.dirname(require.resolve('sass', { paths: [path.join(repoRoot, 'apps/web')] }));
const sass = require(path.join(sassDir, 'sass.node.js'));

const DESKTOP = 'screen and (min-width: 601px)';

// @core/ is the webpack alias of packages/core/src/web. The URL is made in the test realm: Sass checks
// it against the global URL class, which is jsdom's here, not Node's.
const coreImporter = {
  findFileUrl: (url: string) =>
    url.startsWith('@core/') ? new URL(pathToFileURL(path.join(coreWebDir, url.slice('@core/'.length))).href) : null,
};

const compile = (file: string): CSSStyleSheet => {
  const { css } = sass.compile(path.join(__dirname, file), { importers: [coreImporter] });
  const style = document.createElement('style');

  style.textContent = css;
  document.head.appendChild(style);

  return style.sheet!;
};

/** The declarations of `selector`, in the desktop media query when `media` is given */
const findRule = (sheet: CSSStyleSheet, selector: string, media?: string): CSSStyleDeclaration => {
  const rules = Array.from(sheet.cssRules);
  const scope = media
    ? rules
        .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && rule.media.mediaText === media)
        .flatMap((rule) => Array.from(rule.cssRules))
    : rules;
  const rule = scope.find(
    (item): item is CSSStyleRule => item instanceof CSSStyleRule && item.selectorText === selector,
  );

  if (!rule) throw new Error(`no rule for ${selector}${media ? ` in ${media}` : ''}`);

  return rule.style;
};

afterEach(() => {
  document.head.innerHTML = '';
});

describe('right panel scroll containers', () => {
  test.each([
    ['LayerPanel.module.scss', '.container'],
    ['ObjectPanel.module.scss', '.container'],
    ['PathEditPanel.module.scss', '.panel'],
  ])('the desktop root of %s scrolls and contains what is positioned inside it', (file, selector) => {
    const root = findRule(compile(file), selector, DESKTOP);

    expect(root.getPropertyValue('overflow-y')).toBe('auto');
    expect(root.getPropertyValue('position')).toBe('relative');
  });

  test('the split layer panel does not scroll; its list and parameters fill it and scroll on their own', () => {
    const sheet = compile('LayerPanel.module.scss');
    const split = findRule(sheet, '.container.split', DESKTOP);

    expect(split.getPropertyValue('display')).toBe('flex');
    expect(split.getPropertyValue('flex-direction')).toBe('column');
    expect(split.getPropertyValue('overflow')).toBe('hidden');

    // the list keeps the height it is given (inline, by the resizable box)
    expect(findRule(sheet, '.container.split .list-box').getPropertyValue('flex')).toBe('0 0 auto');
    expect(findRule(sheet, '.layerlist-container').getPropertyValue('position')).toBe('relative');
    expect(findRule(sheet, '.layerlist-container').getPropertyValue('overflow')).toBe('hidden auto');

    // the parameters take the rest, may shrink below their content and scroll it
    const params = findRule(sheet, '.container.split .params-region');

    expect(params.getPropertyValue('flex')).toBe('1 1 0');
    expect(params.getPropertyValue('min-height')).toBe('0');
    expect(params.getPropertyValue('overflow-y')).toBe('auto');
    expect(params.getPropertyValue('position')).toBe('relative');
  });
});
