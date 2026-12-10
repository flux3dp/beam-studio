import type { RecipeId } from './types';

/**
 * Opens a recipe generator, loading its dialog and builders on demand: they stay out of the editor's
 * startup bundle until someone asks for a coaster or a nameplate.
 */
const openRecipeGenerator = async (recipe: RecipeId): Promise<void> => {
  try {
    const { showRecipeGenerator } = await import('./index');

    showRecipeGenerator(recipe);
  } catch (error) {
    console.error(`Failed to load the ${recipe} generator:`, error);
  }
};

export default openRecipeGenerator;
