import { layerPaletteColors } from '@core/app/constants/layerColorPalette';

// Preserve the short SVG paint when toggling fill or switching to a dashed stroke.
export const DEFAULT_VECTOR_COLOR = '#333';

export interface ColorConfig {
  color: string;
  power: number;
  repeat: number;
  speed: number;
}

export const colorConfigMax = { power: 100, repeat: 999, speed: 900 } as const;

export const DefaultColorConfigs: ColorConfig[] = [
  {
    color: '#FF0000',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#FFFF00',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#00FF00',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#00FFFF',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#0000FF',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#FF00FF',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#800000',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#808000',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#008000',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#008080',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#000080',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#800080',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#CCCCCC',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#808080',
    power: 15,
    repeat: 1,
    speed: 50,
  },
  {
    color: '#000000',
    power: 15,
    repeat: 1,
    speed: 50,
  },
];

// the default colour sequence of new layers is the layer colour palette (docs/prd/layer-color-bar.md)
const randomLayerColors = layerPaletteColors;

export const objectsColorPresets = [
  '#F5222D',
  '#FA8C16',
  '#FADB14',
  '#8BBB11',
  '#52C41A',
  '#13A8A8',
  '#1677FF',
  '#2F54EB',
  '#722ED1',
];

export const enum PrintingColors {
  BLACK = '#1D1D1B',
  CYAN = '#009FE3',
  MAGENTA = '#E6007E',
  WHITE = '#E2E2E2',
  YELLOW = '#FFED00',
}

const printingLayerColor = [
  PrintingColors.CYAN,
  PrintingColors.MAGENTA,
  PrintingColors.YELLOW,
  PrintingColors.BLACK,
  PrintingColors.WHITE,
];

export const CMYK = [PrintingColors.CYAN, PrintingColors.MAGENTA, PrintingColors.YELLOW, PrintingColors.BLACK];

export const colorMap = {
  [PrintingColors.BLACK]: 'k',
  [PrintingColors.CYAN]: 'c',
  [PrintingColors.MAGENTA]: 'm',
  [PrintingColors.WHITE]: 'w',
  [PrintingColors.YELLOW]: 'y',
};

export default {
  printingLayerColor,
  randomLayerColors,
};
