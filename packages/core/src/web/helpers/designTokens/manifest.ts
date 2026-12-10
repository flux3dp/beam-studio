/**
 * The colour token manifest: the single source of truth for app colours (design-tokens-and-dark-mode PRD §8).
 *
 * - `colorRoles`: the two-palette semantic roles of PRD §7.3. They are the TARGET values of the visual
 *   migration; a component adopts a role (CSS `var(--bs-<role>)`, Sass `tokens.role(<role>)`, JS
 *   `getRoleColor`) only in a reviewed patch of rollout step 2 (light) or step 3 (dark).
 * - `compatColors`: the exact colours some consumers paint today, under a shared name, so the same value
 *   feeds Sass, Ant Design and JS until each consumer moves to a role. Changing one is a visible change.
 *
 * Generated from this file: `styles/_tokens.scss` (run the designTokens specs with UPDATE_DESIGN_TOKENS=1 to
 * rewrite it) and the runtime custom-property stylesheet (`renderTokenStylesheet`). Keep values lower case.
 */

export const SHADES = ['light', 'dark'] as const;

export type Shade = (typeof SHADES)[number];

interface RoleEntry {
  dark: string;
  light: string;
  /** what the role is for, from PRD §7.3 */
  use: string;
}

export const colorRoles = {
  action: { dark: '#8cbfff', light: '#0958d9', use: 'Solid primary controls' },
  'action-hover': { dark: '#a5cdff', light: '#003eb3', use: 'Primary control under pointer, same on-action ink' },
  'action-pressed': { dark: '#78afe8', light: '#002c8c', use: 'Pressed primary control, same on-action ink' },
  brand: { dark: '#f8d464', light: '#f8d464', use: 'FLUX brand CTA, independent of warning' },
  'canvas-bed': { dark: '#ffffff', light: '#ffffff', use: 'Document bed, fixed in both appearances' },
  'canvas-surround': { dark: '#f0f0f0', light: '#f0f0f0', use: 'Pasteboard around the bed, fixed' },
  chrome: { dark: '#171a1e', light: '#333333', use: 'Inverse top/title bar' },
  'control-border': { dark: '#8593a3', light: '#747c85', use: 'Functional input boundary' },
  'control-border-raised': {
    dark: '#8593a3',
    light: '#cccccc',
    use: 'Functional boundary on panels and raised surfaces: a quiet hairline at rest, hover and focus carry the contrast',
  },
  danger: { dark: '#ff9da6', light: '#a32132', use: 'Status icon and text on surfaces' },
  divider: { dark: '#424a54', light: '#d6dade', use: 'Decorative division' },
  focus: {
    dark: '#99c8ff',
    light: '#0074bf',
    use: '2 px visible focus edge (use on-chrome on the inverse bar)',
  },
  link: { dark: '#99c8ff', light: '#0958d9', use: 'Links' },
  'link-hover': { dark: '#a5cdff', light: '#003eb3', use: 'Hovered link' },
  'link-pressed': { dark: '#78afe8', light: '#002c8c', use: 'Pressed link' },
  'on-action': { dark: '#122031', light: '#ffffff', use: 'Ink on a solid primary control' },
  'on-brand': { dark: '#161a1e', light: '#161a1e', use: 'Ink on the brand CTA' },
  'on-chrome': { dark: '#f1f3f5', light: '#ffffff', use: 'Controls and text on the inverse bar' },
  'on-tooltip': { dark: '#ffffff', light: '#ffffff', use: 'Tooltip text' },
  scrim: { dark: 'rgba(0, 0, 0, 0.6)', light: 'rgba(0, 0, 0, 0.45)', use: 'Modal backdrop only' },
  success: { dark: '#93dca2', light: '#236432', use: 'Status icon and text on surfaces' },
  'surface-app': { dark: '#181b20', light: '#f0f0f0', use: 'App background and loading shell' },
  'surface-hover': { dark: '#39414b', light: '#e9edf1', use: 'Neutral row under pointer' },
  'surface-panel': { dark: '#252a30', light: '#f8f8f8', use: 'Tool and settings panels' },
  'surface-raised': {
    dark: '#30353e',
    light: '#ffffff',
    use: 'Menus, dialogs, tooltip/overlay plates and fields',
  },
  'surface-selected': {
    dark: '#263e58',
    light: '#e6f0fc',
    use: 'Selected row with check, marker or explicit state',
  },
  text: { dark: '#f1f3f5', light: '#1e1e1e', use: 'Titles and body text' },
  'text-disabled': {
    dark: '#a8b0ba',
    light: '#636970',
    use: 'Inactive label, paired with disabled semantics, no extra low opacity',
  },
  'text-secondary': { dark: '#bac2cc', light: '#595f66', use: 'Readable hints, units, placeholders' },
  'tooltip-surface': { dark: '#1e1e1e', light: '#1e1e1e', use: 'Opaque tooltip background and arrow' },
  'transparency-dark': { dark: '#e0e0e0', light: '#e0e0e0', use: 'Dark transparency checker' },
  'transparency-light': { dark: '#f7f7f7', light: '#f7f7f7', use: 'Light transparency checker' },
  warning: { dark: '#ffc578', light: '#804800', use: 'Status icon and text on surfaces' },
} as const satisfies Record<string, RoleEntry>;

export type ColorRole = keyof typeof colorRoles;

interface CompatEntry {
  /** the legacy styles/_variables.scss variable that must hold the same colour, if any */
  sassVariable?: string;
  /** who paints it today */
  use: string;
  value: string;
}

export const compatColors = {
  'chrome-disabled': { sassVariable: '$disabled-gray', use: 'Disabled chrome control', value: '#8c8c8c' },
  'danger-action': { use: 'Destructive command', value: '#cf1322' },
  'danger-action-hover': { use: 'Hovered destructive command', value: '#a8071a' },
  'danger-action-pressed': { use: 'Pressed destructive command', value: '#820014' },
  'field-edge-hover': { use: 'Hovered editable underline', value: '#8c8c8c' },
  'field-focus': {
    sassVariable: '$focus-edge-color',
    use: 'The 2 px focus edge of right-panel fields: Sass $focus-edge-color and antd-config fieldFocusColor',
    value: '#0074bf',
  },
  'field-glyph': { use: 'Select arrow inside a field', value: '#8c8c8c' },
  'hint-secondary': { sassVariable: '$tertiary-gray', use: 'Secondary hint and unit text', value: '#6b6b6b' },
  'job-focus-inner': { use: 'Inner focus line on the job control', value: '#1e1e1e' },
  'job-yellow': { sassVariable: '$job-button-yellow', use: 'Job button background', value: '#f6c026' },
  'layer-indicator': { use: 'Current layer and drag insertion marker', value: '#0091ff' },
  'neutral-button-pressed-bg': { use: 'Pressed outline brand button', value: '#e6e6e6' },
  'object-active': { use: 'Active object control', value: '#0091ff' },
  'primary-blue': {
    sassVariable: '$primary-blue',
    use: 'Accent blue; the maintenance health ring while an essential task is due',
    value: '#1890ff',
  },
  'secondary-button-border': { use: 'Secondary button border', value: '#d9d9d9' },
  'secondary-button-hover-bg': { sassVariable: '$light-blue', use: 'Hovered secondary button', value: '#f0f7ff' },
  'secondary-button-pressed-bg': { use: 'Pressed secondary button', value: '#e6f4ff' },
  'segmented-interaction-bg': { use: 'Segment interaction background', value: '#e6f4ff' },
  'segmented-label': { use: 'Unselected segment label', value: '#595959' },
  'selection-accent': { use: 'Selection and checked controls', value: '#1677ff' },
  'status-critical': { sassVariable: '$status-critical', use: 'Critical status indicator', value: '#fe4348' },
  'status-info': { use: 'Information status indicator', value: '#1677ff' },
  'status-normal': {
    sassVariable: '$status-normal',
    use: 'Healthy status green; the maintenance health ring once every essential task is up to date',
    value: '#4fbb30',
  },
  'status-warning': { sassVariable: '$status-warning', use: 'Warning status indicator', value: '#faa22d' },
  'switch-off': { use: 'Unchecked switch track', value: '#bfbfbf' },
  'switch-off-hover': { use: 'Hovered unchecked switch track', value: '#8c8c8c' },
  'tool-pressed': { sassVariable: '$pressed-gray', use: 'Pressed editor tool', value: '#c9c9c9' },
} as const satisfies Record<string, CompatEntry>;

export type CompatColorName = keyof typeof compatColors;
