import type { RecipePart } from '../../dialogs/RecipeGenerator/types';

// Assembly Lab looks down on XY, with +Y toward the back of the table and +Z up.
// Its local origin is the bounding-box centre of the corresponding flat cutout.
export function part(
  name: string,
  cuts: number[],
  thickness: number,
  position: RecipePart['position'],
  rotation: RecipePart['rotation'] = [0, 0, 0, 1],
): RecipePart {
  return { cuts, name, position, rotation, thickness };
}
