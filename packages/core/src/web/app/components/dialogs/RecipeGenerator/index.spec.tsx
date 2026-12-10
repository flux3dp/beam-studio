import React from 'react';

const mockAddDialogComponent = jest.fn();
const mockIsIdExist = jest.fn();
const mockPopDialogById = jest.fn();
const mockBuildRecipe = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  addDialogComponent: (...args: any[]) => mockAddDialogComponent(...args),
  isIdExist: (...args: any[]) => mockIsIdExist(...args),
  popDialogById: (...args: any[]) => mockPopDialogById(...args),
}));
jest.mock('./RecipeGenerator', () => () => <div />);
jest.mock('./builders/buildRecipe', () => ({
  buildRecipe: (...args: any[]) => mockBuildRecipe(...args),
}));

import { forgetAllSettings, rememberSettings } from '@core/app/components/Generators/rememberedSettings';

import { showRecipeGenerator } from './index';
import { RECIPES } from './recipes';
import { useCoasterStore, useNameplateStore } from './useRecipeStore';

describe('showRecipeGenerator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    forgetAllSettings();
    mockIsIdExist.mockReturnValue(false);
    mockBuildRecipe.mockReturnValue(new Promise(() => {}));
  });

  test('opens on the factory defaults when nothing was imported in this tab', () => {
    showRecipeGenerator('coaster');

    expect(mockAddDialogComponent).toHaveBeenCalledWith('coaster-generator', expect.anything());
    expect(useCoasterStore.getState().form).toEqual(RECIPES.coaster.getDefaults());
    expect(useCoasterStore.getState().openedForm).toEqual(RECIPES.coaster.getDefaults());
  });

  test('reopens on the last successful import of the same recipe only', () => {
    const nameplate = { ...RECIPES.nameplate.getDefaults(), holes: 'none' as const, text: '工作室' };

    rememberSettings('nameplate', nameplate);
    showRecipeGenerator('nameplate');
    showRecipeGenerator('coaster');

    expect(useNameplateStore.getState().form).toEqual(nameplate);
    expect(useCoasterStore.getState().form).toEqual(RECIPES.coaster.getDefaults());
  });

  test('closing ends the session and removes the dialog', () => {
    showRecipeGenerator('coaster');

    const revision = useCoasterStore.getState().revision;

    mockAddDialogComponent.mock.calls[0][1].props.onClose();

    expect(mockPopDialogById).toHaveBeenCalledWith('coaster-generator');
    expect(useCoasterStore.getState().revision).toBeGreaterThan(revision);
  });

  test('a second launch while open focuses the open dialog instead of opening another', () => {
    document.body.innerHTML = '<div data-recipe-generator="nameplate"><input id="name" /></div>';
    mockIsIdExist.mockReturnValue(true);

    showRecipeGenerator('nameplate');

    expect(mockAddDialogComponent).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(document.getElementById('name'));
  });
});
