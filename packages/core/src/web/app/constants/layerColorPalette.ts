/**
 * Layer paint for new layers and picker presets, in LightBurn family order. The position is also
 * the swatch number. Keep legacyHex for exact slot lookup when a document uses the earlier paint.
 * docs/prd/layer-color-bar.md records the OKLCH coordinates and measured contrast.
 */
export const layerColorPalette = [
  { hex: '#333333', key: 'black', legacyHex: '#333333' },
  { hex: '#3168EB', key: 'blue', legacyHex: '#215CB6' },
  { hex: '#D71A29', key: 'red', legacyHex: '#B53031' },
  { hex: '#008759', key: 'green', legacyHex: '#3C9D6A' },
  { hex: '#B28200', key: 'yellow', legacyHex: '#AA8D27' },
  { hex: '#B94D00', key: 'orange', legacyHex: '#B75F21' },
  { hex: '#00838D', key: 'cyan', legacyHex: '#3B9CA5' },
  { hex: '#9E0D8F', key: 'magenta', legacyHex: '#9E3A93' },
  { hex: '#707478', key: 'gray', legacyHex: '#838383' },
  { hex: '#224590', key: 'navy', legacyHex: '#213A7E' },
  { hex: '#7B092D', key: 'dark_red', legacyHex: '#721C1C' },
  { hex: '#0D6C37', key: 'dark_green', legacyHex: '#256637' },
  { hex: '#757B08', key: 'olive', legacyHex: '#7A7632' },
  { hex: '#834827', key: 'brown', legacyHex: '#7B461E' },
  { hex: '#007ABD', key: 'sky_blue', legacyHex: '#448DD4' },
  { hex: '#74308F', key: 'purple', legacyHex: '#672675' },
  { hex: '#434B53', key: 'dark_gray', legacyHex: '#555555' },
  { hex: '#CA4577', key: 'rose', legacyHex: '#CD6F87' },
  { hex: '#784FD2', key: 'violet', legacyHex: '#7A58B7' },
  { hex: '#00666D', key: 'teal', legacyHex: '#267D81' },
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

type PaletteSlot = (typeof layerColorPalette)[number] & { number: number };

const slotsByColor = new Map<string, PaletteSlot>();

layerColorPalette.forEach((entry, index) => {
  const slot = { ...entry, number: index + 1 };

  slotsByColor.set(entry.hex, slot);
  slotsByColor.set(entry.legacyHex, slot);
});

export const getLayerPaletteSlot = (color: string): PaletteSlot | undefined =>
  slotsByColor.get(normalizeLayerColor(color));

/** Comparison key for the picker, the colour bar and automatic allocation. Keep document paint separate. */
export const getLayerPaletteColor = (color: string): string =>
  getLayerPaletteSlot(color)?.hex ?? normalizeLayerColor(color);
