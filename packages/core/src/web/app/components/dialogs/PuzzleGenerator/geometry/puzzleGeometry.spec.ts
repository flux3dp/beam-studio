import { getDefaultPuzzleStateById } from '../puzzleTypes.config';

import { computePuzzleGeometry } from './puzzleGeometry';
import { getHexBoardRadiusLimit } from './shapes/hexagon';

describe('puzzle export bounds', () => {
  it('uses the visible height of a heart instead of the Bézier construction height', () => {
    const state = { ...getDefaultPuzzleStateById('heart'), pieceSize: 60, rows: 6 };
    const geometry = computePuzzleGeometry(state, 'heart');

    expect(geometry.meta.boundaryHeight).toBeGreaterThan(375);
    expect(geometry.frameHeight).toBe(360);
  });

  it('reserves image bleed only when the image will be exported', () => {
    const state = getDefaultPuzzleStateById('rectangle');
    const image = { ...state.image, bleed: 2, dataUrl: 'data:image/png;base64,AA==', enabled: true };
    const bounds = (exportAs: 'engrave' | 'none') =>
      computePuzzleGeometry({ ...state, image: { ...image, exportAs } }, 'rectangle');

    expect(bounds('none').frameHeight).toBe(75);
    expect(bounds('engrave').frameHeight).toBe(79);
  });

  it('limits hexagon corners where the rim would intersect a sharp or rounded opening', () => {
    const limit = getHexBoardRadiusLimit(75, 60, 0, 1);

    expect(limit).toBeGreaterThan(1);
    expect(limit).toBeLessThan(6);
    expect(getHexBoardRadiusLimit(75, 60, 2, 1)).toBeGreaterThan(limit!);
    expect(getHexBoardRadiusLimit(75, 60, 0, 30)).toBeNull();
  });
});
