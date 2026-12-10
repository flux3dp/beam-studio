import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { getRememberedSettings } from '@core/app/components/Generators/rememberedSettings';

import { focusOpenDialog } from './focus';
import RecipeGenerator from './RecipeGenerator';
import { RECIPES } from './recipes';
import type { RecipeForms, RecipeId } from './types';
import { getRecipeStore } from './useRecipeStore';

/**
 * Opens the coaster or nameplate generator on the settings of its last import in this tab, else on the
 * factory defaults. A second launch while it is open brings the open dialog back into focus.
 */
export const showRecipeGenerator = <R extends RecipeId>(recipe: R): void => {
  const dialogId = `${recipe}-generator`;

  if (isIdExist(dialogId)) {
    focusOpenDialog(recipe);

    return;
  }

  const store = getRecipeStore(recipe);

  store.getState().open(getRememberedSettings<RecipeForms[R]>(recipe) ?? RECIPES[recipe].getDefaults());
  addDialogComponent(
    dialogId,
    <RecipeGenerator
      onClose={() => {
        store.getState().close();
        popDialogById(dialogId);
      }}
      recipe={recipe}
    />,
  );
};
