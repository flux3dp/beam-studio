import { contrastRatio } from './contrast';
import type { ColorRole, Shade } from './index';
import {
  colorRoles,
  COMPAT_NAMES,
  compatColors,
  cssVariable,
  cssVariableName,
  getCompatColor,
  getPalette,
  getRoleColor,
  ROLE_NAMES,
  SHADES,
} from './index';
import { renderTokenStylesheet } from './renderStylesheet';

const HEX = /^#[0-9a-f]{6}$/;

const ratio = (foreground: ColorRole, background: ColorRole, shade: Shade): number =>
  Math.round(contrastRatio(getRoleColor(foreground, shade), getRoleColor(background, shade)) * 100) / 100;

describe('colour token manifest', () => {
  test('every role has a lower-case colour in both palettes', () => {
    ROLE_NAMES.forEach((role) => {
      SHADES.forEach((shade) => {
        const value = colorRoles[role][shade];

        if (role === 'scrim') expect(value).toMatch(/^rgba\(0, 0, 0, 0\.\d+\)$/);
        else expect(value).toMatch(HEX);
      });
    });
  });

  test('the work surface and brand stay the same in both palettes (PRD §7.2)', () => {
    (['canvas-bed', 'canvas-surround', 'brand', 'on-brand'] as const).forEach((role) => {
      expect(getRoleColor(role, 'dark')).toBe(getRoleColor(role, 'light'));
    });
    expect(getRoleColor('canvas-bed', 'dark')).toBe('#ffffff');
  });

  test('the light chrome is the present top/title bar grey', () => {
    expect(getRoleColor('chrome', 'light')).toBe('#333333');
  });

  test('lookups agree with the manifest', () => {
    expect(getPalette('dark')['surface-app']).toBe('#181b20');
    expect(cssVariableName('text-secondary')).toBe('--bs-text-secondary');
    expect(getRoleColor('focus', 'light')).toBe(getCompatColor('field-focus'));
    expect(cssVariable('focus')).toBe('var(--bs-focus)');
    COMPAT_NAMES.forEach((name) => expect(getCompatColor(name)).toBe(compatColors[name].value));
  });

  describe('contrast gates (PRD §7.3)', () => {
    test('reproduces the sample ratios the PRD quotes', () => {
      expect([
        ratio('text-secondary', 'surface-panel', 'light'),
        ratio('text-secondary', 'surface-panel', 'dark'),
      ]).toEqual([6.08, 8.04]);
      expect([ratio('on-action', 'action', 'light'), ratio('on-action', 'action', 'dark')]).toEqual([6.16, 8.63]);
      expect([
        ratio('control-border', 'surface-panel', 'light'),
        ratio('control-border', 'surface-panel', 'dark'),
      ]).toEqual([3.98, 4.61]);
    });

    const surfaces: ColorRole[] = [
      'surface-app',
      'surface-panel',
      'surface-raised',
      'surface-hover',
      'surface-selected',
    ];

    test.each(SHADES)('%s: text, hints, disabled labels, links and status read at 4.5:1 on every surface', (shade) => {
      const inks: ColorRole[] = ['text', 'text-secondary', 'text-disabled', 'link', 'success', 'warning', 'danger'];

      surfaces.forEach((surface) => {
        inks.forEach((ink) => expect([ink, surface, ratio(ink, surface, shade) >= 4.5]).toEqual([ink, surface, true]));
      });
    });

    test.each(SHADES)('%s: input outlines and the focus edge reach 3:1 on panels and fields', (shade) => {
      (['control-border', 'focus'] as const).forEach((edge) => {
        (['surface-app', 'surface-panel', 'surface-raised'] as const).forEach((surface) => {
          expect([edge, surface, ratio(edge, surface, shade) >= 3]).toEqual([edge, surface, true]);
        });
      });
    });

    test.each(SHADES)('%s: ink on solid controls, the inverse bar and the brand CTA reads at 4.5:1', (shade) => {
      const pairs: Array<[ColorRole, ColorRole]> = [
        ['on-action', 'action'],
        ['on-action', 'action-hover'],
        ['on-action', 'action-pressed'],
        ['on-chrome', 'chrome'],
        ['on-brand', 'brand'],
      ];

      pairs.forEach(([ink, plate]) =>
        expect([ink, plate, ratio(ink, plate, shade) >= 4.5]).toEqual([ink, plate, true]),
      );
    });
  });
});

describe('generated custom-property stylesheet', () => {
  const css = renderTokenStylesheet();

  test('declares every light role on :root and every dark role under the dark attribute', () => {
    const [light, dark] = css.split(":root[data-appearance='dark'] {");

    ROLE_NAMES.forEach((role) => {
      expect(light).toContain(`--bs-${role}: ${getRoleColor(role, 'light')};`);
      expect(dark).toContain(`--bs-${role}: ${getRoleColor(role, 'dark')};`);
    });
    expect(dark).toContain('color-scheme: dark;');
  });

  test('binds antd-mobile text, background, primary and border variables in the dark appearance only', () => {
    const [light, dark] = css.split(":root[data-appearance='dark'] {");

    ['--adm-color-text:', '--adm-color-background:', '--adm-color-primary:', '--adm-color-border:'].forEach((name) => {
      expect(light).not.toContain(name);
      expect(dark).toContain(name);
    });
    expect(dark).toContain('--adm-color-primary: var(--bs-action);');
  });

  test('every rule other than the light custom properties is scoped to the dark attribute', () => {
    // the first line of each selector list, one per rule
    const selectors = [...css.matchAll(/^([^\s/}][^{\n]*)[{,]$/gm)].map(([, selector]) => selector.trim());

    expect(selectors[0]).toBe(':root');
    selectors.slice(1).forEach((selector) => expect(selector.startsWith(":root[data-appearance='dark']")).toBe(true));
  });
});
