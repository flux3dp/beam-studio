import type { ColorRole, CompatColorName, Shade } from './manifest';
import { colorRoles, compatColors, SHADES } from './manifest';

export type { ColorRole, CompatColorName, Shade };
export { colorRoles, compatColors, SHADES };

export const ROLE_NAMES = Object.keys(colorRoles) as ColorRole[];

export const COMPAT_NAMES = Object.keys(compatColors) as CompatColorName[];

/** The CSS custom property of a role, scoped to <html> so body portals inherit it */
export const cssVariableName = (role: ColorRole): `--bs-${ColorRole}` => `--bs-${role}`;

/** `var(--bs-<role>)`, for inline styles that must follow the effective appearance */
export const cssVariable = (role: ColorRole): string => `var(${cssVariableName(role)})`;

/** A role's concrete colour in one palette, for APIs that need a value (antd derives shades in JS, native chrome) */
export const getRoleColor = (role: ColorRole, shade: Shade): string => colorRoles[role][shade];

export const getPalette = (shade: Shade): Record<ColorRole, string> =>
  Object.fromEntries(ROLE_NAMES.map((role) => [role, colorRoles[role][shade]])) as Record<ColorRole, string>;

/** A consumer's exact present colour, shared by name until that consumer moves to a role */
export const getCompatColor = (name: CompatColorName): string => compatColors[name].value;
