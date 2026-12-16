import { colorRoles, COMPAT_NAMES, compatColors, ROLE_NAMES } from './index';

export const SASS_PARTIAL_PATH = 'packages/core/src/web/styles/_tokens.scss';

/**
 * The text of styles/_tokens.scss. Sass sees literal colours only (compatibility entries), so legacy colour
 * maths such as rgba($focus-edge-color, 0.5) keeps working; roles are CSS variables behind `role()`.
 */
export const renderSassPartial = (): string =>
  [
    '// Generated from packages/core/src/web/helpers/designTokens/manifest.ts. Do not edit: change the manifest,',
    '// then run UPDATE_DESIGN_TOKENS=1 npx jest -c packages/core/jest.config.ts --runInBand \\',
    '//   packages/core/src/web/helpers/designTokens/generated.spec.ts',
    "@use 'sass:list';",
    "@use 'sass:map';",
    '',
    "// Compatibility literals: a consumer's exact present colour, shared by name until it moves to a role.",
    ...COMPAT_NAMES.flatMap((name) => [`// ${compatColors[name].use}`, `$${name}: ${compatColors[name].value};`]),
    '',
    '// Semantic roles (PRD §7.3). Their colours follow the appearance on <html>, so Sass only sees var(--bs-*).',
    `$roles: (\n  ${ROLE_NAMES.join(',\n  ')}\n);`,
    '',
    '// Default stylesheet when appearance switching is disabled. Only publish roles used by the caller.',
    '$light-roles: (',
    ...ROLE_NAMES.map((role) => `  ${role}: ${colorRoles[role].light},`),
    ');',
    '@mixin light-role-defaults($names...) {',
    '  @each $name in $names {',
    '    --bs-#{$name}: #{map.get($light-roles, $name)};',
    '  }',
    '}',
    '',
    '/// The default UI only publishes some roles. Keep the light palette until a theme supplies a value.',
    '@function role($name) {',
    '  @if not list.index($roles, $name) {',
    '    @error \'Unknown colour role "#{$name}". The roles are listed in helpers/designTokens/manifest.ts.\';',
    '  }',
    '',
    '  @return var(--bs-#{$name}, #{map.get($light-roles, $name)});',
    '}',
    '',
  ].join('\n');
