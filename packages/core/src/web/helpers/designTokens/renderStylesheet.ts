import type { ColorRole, Shade } from './index';
import { cssVariable, cssVariableName, getRoleColor, ROLE_NAMES } from './index';

/** antd-mobile's own colour variables, bound to roles in the dark appearance (PRD §8) */
const ANTD_MOBILE_BINDINGS: Array<[string, ColorRole]> = [
  ['--adm-color-primary', 'action'],
  ['--adm-color-success', 'success'],
  ['--adm-color-warning', 'warning'],
  ['--adm-color-danger', 'danger'],
  ['--adm-color-text', 'text'],
  ['--adm-color-text-secondary', 'text-secondary'],
  ['--adm-color-weak', 'text-disabled'],
  ['--adm-color-light', 'divider'],
  ['--adm-color-border', 'divider'],
  ['--adm-color-box', 'surface-panel'],
  ['--adm-color-background', 'surface-raised'],
  ['--adm-color-text-light-solid', 'on-action'],
];

const DARK_ROOT = ":root[data-appearance='dark']";

const declarations = (shade: Shade): string[] =>
  ROLE_NAMES.map((role) => `  ${cssVariableName(role)}: ${getRoleColor(role, shade)};`);

/**
 * The custom-property stylesheet generated from the manifest. Light roles sit on :root, dark ones on
 * :root[data-appearance='dark'], so body portals (menus, modals, messages) inherit them. The dark block also
 * binds antd-mobile's variables and the two apps' legacy global base rules (body background, ink, links,
 * modal close buttons and the :focus-visible ring of base/_global.scss).
 */
export const renderTokenStylesheet = (): string =>
  [
    '/* Generated from helpers/designTokens/manifest.ts (design-tokens-and-dark-mode PRD) */',
    ':root {',
    ...declarations('light'),
    '}',
    `${DARK_ROOT} {`,
    '  color-scheme: dark;',
    ...declarations('dark'),
    ...ANTD_MOBILE_BINDINGS.map(([name, role]) => `  ${name}: ${cssVariable(role)};`),
    '}',
    `${DARK_ROOT},`,
    `${DARK_ROOT} body {`,
    `  background-color: ${cssVariable('surface-app')};`,
    `  color: ${cssVariable('text')};`,
    '}',
    `${DARK_ROOT} a {`,
    `  color: ${cssVariable('link')};`,
    '}',
    `${DARK_ROOT} .ant-modal-content > .ant-modal-close {`,
    `  color: ${cssVariable('text-secondary')};`,
    '}',
    `${DARK_ROOT} .ant-modal-content > .ant-modal-close:is(:hover, :focus-visible) {`,
    `  color: ${cssVariable('text')};`,
    `  background: ${cssVariable('surface-hover')};`,
    '}',
    `${DARK_ROOT} :focus-visible:where(:not(input, textarea, [contenteditable='true'])) {`,
    `  outline-color: var(--focus-edge-color, ${cssVariable('focus')});`,
    '}',
    '',
  ].join('\n');
