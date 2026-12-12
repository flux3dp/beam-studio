import type { Stack } from './build';

export const palettes = [
  ['#fff0c8', '#ffb85d', '#8cd1bf', '#48a5a0', '#216875', '#10394a'],
  ['#fae6b7', '#f3b669', '#d97b50', '#aa5543', '#644159', '#322d48'],
  ['#e6f3e9', '#9ed9c3', '#60b3ad', '#34818e', '#21576c', '#132f45'],
  ['#f2e3c3', '#d9b981', '#c89964', '#a67545', '#7f5031', '#492d27'],
  ['#fff1e7', '#ffaf94', '#e66162', '#b24165', '#732658', '#391e41'],
  ['#fff3cb', '#f7c661', '#d9852c', '#b3451e', '#682713', '#351d18'],
  ['#fff7e1', '#efd693', '#be8544', '#976634', '#533b2c', '#221b17'],
  ['#fbf2e6', '#e4c7a6', '#c59280', '#8a594c', '#683732', '#361a20'],
  ['#fcffe4', '#dfde85', '#a7be62', '#63904d', '#316248', '#15322c'],
  ['#efffee', '#9fe9bf', '#53bd97', '#278276', '#135259', '#092d39'],
  ['#e9f9ff', '#a4d2f4', '#659bec', '#3661bd', '#243276', '#151840'],
  ['#eedff8', '#fa91a4', '#c366af', '#7253ad', '#3b3379', '#151e4b'],
  ['#fcf1ed', '#f4c1d7', '#d589b9', '#975692', '#593665', '#2a1e3e'],
  ['#fff9dd', '#ffc663', '#ff7772', '#467d9a', '#27496a', '#132539'],
  ['#fffdf8', '#e1dac9', '#aaa393', '#787466', '#494538', '#1d1c18'],
  ['#f8fafc', '#c5cfda', '#8998ad', '#566578', '#303949', '#10141b'],
];

export interface Finish {
  edits: Record<number, string>;
  palette: number;
  reversed: boolean;
}

export const original: Finish = { edits: {}, palette: 0, reversed: false };

export function sheetColors({ edits, palette, reversed }: Finish, count: number): string[] {
  const scale = palettes[palette];

  return Array.from({ length: count }, (_, i) => {
    const index = reversed ? count - 1 - i : i;

    return edits[index] ?? scale[Math.round((index * (scale.length - 1)) / (count - 1))];
  });
}

export function paintStack(stack: Stack, colors: string[]): Stack {
  return { ...stack, parts: stack.parts.map((part, i) => ({ ...part, color: colors[i] })) };
}
