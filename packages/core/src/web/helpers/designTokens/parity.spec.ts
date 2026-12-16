/**
 * Parity fixtures for the token foundation (design-tokens-and-dark-mode PRD, rollout step 1, D1).
 * The values below were recorded on the build before the tokens existed; the token-backed build must
 * reproduce them exactly. A failure here is a visible colour change, not a stale fixture: update a
 * value only in a reviewed light-roles patch (rollout step 2).
 */
import path from 'path';

import * as antdConfig from '@core/app/constants/antd-config';

import { COMPAT_NAMES, compatColors, getRoleColor } from './index';

const repoRoot = path.resolve(__dirname, '../../../../../..');
const stylesDir = path.join(repoRoot, 'packages/core/src/web/styles');

// The Sass compiler the apps build with (core has no direct dependency on it). Its Node build, which reads
// files: under jsdom the package's export conditions would pick the browser build.
const sassDir = path.dirname(require.resolve('sass', { paths: [path.join(repoRoot, 'apps/web')] }));
const sass = require(path.join(sassDir, 'sass.node.js'));

/** Every colour of styles/_variables.scss as compiled before the token foundation */
const LEGACY_SASS_COLOURS = {
  backgroundColor: '#f0f0f0',
  'focus-edge-color': '#0091ff',
  'job-button-yellow': '#f6c026',
  'light-blue': '#f0f7ff',
  panelBorderColor: '#e0e0e0',
  'primary-blue': '#1890ff',
  'primary-blue-hover': '#40a9ff',
  'primary-gray': '#1e1e1e',
  'print-default-font-color': '#4a4a4a',
  'reward-yellow': '#f6c026',
  'secondary-gray': '#7c7c7c',
  'status-critical': '#fe4348',
  'status-normal': '#4fbb30',
  'status-warning': '#faa22d',
  'tertiary-gray': '#6b6b6b',
};

const compileVariables = (names: string[], module = 'variables'): Record<string, string> => {
  const source = [
    `@use '${module}' as v;`,
    ':root {',
    ...names.map((name) => `  --probe-${name}: #{v.$${name}};`),
    '}',
  ].join('\n');
  const { css } = sass.compileString(source, { loadPaths: [stylesDir] });

  return Object.fromEntries(
    names.map((name) => {
      const match = new RegExp(`--probe-${name}: ([^;]+);`).exec(css);

      if (!match) throw new Error(`Missing compiled Sass variable ${name}`);

      return [name, match[1].trim().toLowerCase()];
    }),
  );
};

describe('design token parity with the pre-token build', () => {
  test('styles/_variables.scss compiles every legacy colour to its previous value', () => {
    expect(compileVariables(Object.keys(LEGACY_SASS_COLOURS))).toEqual(LEGACY_SASS_COLOURS);
  });

  test('Sass colour maths on a legacy variable still evaluates (no CSS variable behind it)', () => {
    const { css } = sass.compileString(
      "@use 'variables' as v; a { color: rgba(v.$focus-edge-color, 0.5); border-color: rgba(v.$primary-blue, 0.1); }",
      { loadPaths: [stylesDir] },
    );

    expect(css).toContain('color: rgba(0, 145, 255, 0.5)');
    expect(css).toContain('border-color: rgba(24, 144, 255, 0.1)');
  });

  test.each(COMPAT_NAMES)('compatibility colour %s holds the value of its legacy Sass variable', (name) => {
    const entry = compatColors[name];
    const variable = 'sassVariable' in entry ? entry.sassVariable.slice(1) : name;
    const module = 'sassVariable' in entry ? 'variables' : 'tokens';

    expect(compileVariables([variable], module)[variable]).toBe(entry.value);
  });

  test('tokens.role() keeps panels opaque and labels readable before the appearance stylesheet loads', () => {
    const { css } = sass.compileString(
      "@use 'tokens'; a { background: tokens.role(surface-raised); color: tokens.role(text-secondary); }",
      {
        loadPaths: [stylesDir],
      },
    );

    expect(css).toContain(`background: var(--bs-surface-raised, ${getRoleColor('surface-raised', 'light')});`);
    expect(css).toContain(`color: var(--bs-text-secondary, ${getRoleColor('text-secondary', 'light')});`);
  });

  test('tokens.role() stops the build on an unknown role', () => {
    expect(() =>
      sass.compileString("@use 'tokens'; a { color: tokens.role(text-tertiary); }", { loadPaths: [stylesDir] }),
    ).toThrow('Unknown colour role "text-tertiary"');
  });

  test('scoped Ant Design themes in app/constants/antd-config.ts are unchanged', () => {
    expect(JSON.parse(JSON.stringify(antdConfig))).toMatchSnapshot();
  });

  test('the field focus edge keeps its exact colour and 2 px geometry', () => {
    expect(antdConfig.fieldFocusColor).toBe('#0091ff');
    expect(antdConfig.fieldFocusShadow).toBe('inset 0 -2px 0 var(--focus-edge-color, #0091ff)');
  });
});
