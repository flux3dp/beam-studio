/**
 * The default layer colours: the swatches of the layer colour bar, the colour sequence of new
 * layers and the presets of the layer colour picker (docs/prd/layer-color-bar.md).
 *
 * Families and order follow LightBurn 00-16 (plus 20, 25 and 27), less saturated, and every colour
 * is at least 3:1 against the white work area and against the bar's background. `key` is the name
 * under `layer_color_bar.colors` in the language files. Do not reorder: the order is what users
 * coming from LightBurn and RDWorks know (black, blue, red, green...), and `#333333` must stay
 * first, it is the colour of Layer 1 in every existing document.
 */
export const layerColorPalette = [
  { hex: '#333333', key: 'black' },
  { hex: '#215CB6', key: 'blue' },
  { hex: '#B53031', key: 'red' },
  { hex: '#3C9D6A', key: 'green' },
  { hex: '#AA8D27', key: 'yellow' },
  { hex: '#B75F21', key: 'orange' },
  { hex: '#3B9CA5', key: 'cyan' },
  { hex: '#9E3A93', key: 'magenta' },
  { hex: '#838383', key: 'gray' },
  { hex: '#213A7E', key: 'navy' },
  { hex: '#721C1C', key: 'dark_red' },
  { hex: '#256637', key: 'dark_green' },
  { hex: '#7A7632', key: 'olive' },
  { hex: '#7B461E', key: 'brown' },
  { hex: '#448DD4', key: 'sky_blue' },
  { hex: '#672675', key: 'purple' },
  { hex: '#555555', key: 'dark_gray' },
  { hex: '#CD6F87', key: 'rose' },
  { hex: '#7A58B7', key: 'violet' },
  { hex: '#267D81', key: 'teal' },
] as const;

export type LayerColorKey = (typeof layerColorPalette)[number]['key'];

export const layerPaletteColors: string[] = layerColorPalette.map(({ hex }) => hex);

/** The light grey of the panels (and of the first, full-width colour bar); the palette is checked against it and against white. */
export const layerColorBarBackground = '#F8F8F8';

/**
 * Hex colours (`#abc`, `#aabbcc`) to upper-case `#RRGGBB`, the form layer colours are compared in.
 * Anything else comes back trimmed and upper-cased.
 */
export const normalizeLayerColor = (color: string): string => {
  const value = color.trim().toUpperCase();
  const short = /^#([0-9A-F])([0-9A-F])([0-9A-F])$/.exec(value);

  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : value;
};
