import { Color } from 'three';

import type { Appearance } from './materials';
import type { Piece } from './types';

export const pieceAt = (pieces: Piece[], face: number) =>
  pieces.findIndex(({ count, start }) => face * 3 >= start && face * 3 < start + count);

/** RGB is linear. Alpha distinguishes an override from the default material and marks the selected solid. */
export function paintPieces(
  buffer: Float32Array,
  pieces: Piece[],
  { layerColors, pieceColors, pieceDefaults }: Pick<Appearance, 'layerColors' | 'pieceColors' | 'pieceDefaults'>,
  selected: number,
) {
  const color = new Color();

  for (const [i, { count, layer, start }] of pieces.entries()) {
    const hex = pieceColors?.get(i) ?? (layer && layerColors?.get(layer)) ?? pieceDefaults?.get(i);
    const state = Number(!!hex) + (i === selected ? 2 : 0);

    if (hex) color.set(hex);

    for (let j = start * 4; j < (start + count) * 4; j += 4) {
      if (hex) color.toArray(buffer, j);

      buffer[j + 3] = state;
    }
  }
}
