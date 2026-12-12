import type { PresetName } from '@core/app/constants/presetNames';

export const finishes = {
  acrylic: { color: '#56aab3', edge: '#216576', metalness: 0, relief: 1.05, roughness: 0.14 },
  cardboard: { color: '#dfba88', edge: '#885332', metalness: 0, relief: 0.78, roughness: 0.96 },
  leather: { color: '#b36a45', edge: '#552d22', metalness: 0, relief: 1.55, roughness: 0.7 },
  metal: { color: '#c8cfd6', edge: '#7d878e', metalness: 0.45, relief: 0.6, roughness: 0.4 },
  slate: { color: '#535960', edge: '#34363c', metalness: 0.12, relief: 0.72, roughness: 0.88 },
  wood: { color: '#edc38e', edge: '#995934', metalness: 0, relief: 1.35, roughness: 0.82 },
} as const;

export type Finish = keyof typeof finishes;

export const tints = {
  amber: '#e4983c',
  aqua: finishes.acrylic.color,
  black: '#15171c',
  blue: '#315aaf',
  red: '#c23d59',
} as const;

export type Tint = keyof typeof tints;

export interface Appearance {
  colors: boolean;
  layerColors?: Map<string, string>;
  material: Finish;
  pieceColors?: Map<number, string>;
  pieceDefaults?: Map<number, string>;
  relief: boolean;
  thickness: number;
  tint: Tint;
  transparency: number;
}

export const defaultTint = (name: string): Tint => (name.startsWith('black_acrylic') ? 'black' : 'aqua');

export function chooseTint(selection: 'clear' | Tint, previous: Pick<Appearance, 'tint' | 'transparency'>) {
  if (selection === 'clear') return { tint: previous.tint, transparency: 100 };

  return { tint: selection, transparency: previous.transparency === 100 ? 0 : previous.transparency };
}

export function getFinish(material?: PresetName['material']): Finish {
  if (!material) return 'wood';

  if (/acrylic|glass|crystal|abs|^pc$/.test(material)) return 'acrylic';

  if (/leather/.test(material)) return 'leather';

  if (/metal|steel|titanium|aluminum|brass|silver|copper|iron|gold/.test(material)) return 'metal';

  if (/card|paper|fabric|canvas|sticker/.test(material)) return 'cardboard';

  if (/stone|slate|rubber/.test(material)) return 'slate';

  return 'wood';
}
