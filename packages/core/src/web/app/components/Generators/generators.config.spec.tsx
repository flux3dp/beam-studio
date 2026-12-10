const mockOpenRecipeGenerator = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({ showBoxGen: jest.fn(), showCodeGenerator: jest.fn() }));
jest.mock('../dialogs/KeyChainGenerator', () => ({ showKeyChainGenerator: jest.fn() }));
jest.mock('../dialogs/PuzzleGenerator', () => ({ showPuzzleGenerator: jest.fn() }));
jest.mock('../dialogs/StampGenerator', () => ({ showStampGenerator: jest.fn() }));
jest.mock('./showMaterialTestGenerator', () => jest.fn());
// loads the dialog with a dynamic import, which Jest cannot run here
jest.mock(
  '../dialogs/RecipeGenerator/open',
  () =>
    (...args: any[]) =>
      mockOpenRecipeGenerator(...args),
);

import { INNER_ENGRAVING_DISABLED_MENU_ITEMS } from '@core/helpers/addOn/innerEngraving';
import { MENU_ITEMS } from '@core/helpers/menubar/menuItemStatus';

import { getGeneratorMenuId, getGenerators } from './generators.config';

const ids = (options?: Parameters<typeof getGenerators>[0]) => getGenerators(options).map(({ id }) => id);

describe('getGenerators', () => {
  test('lists the coaster and nameplate after Stamp and before Material Test', () => {
    expect(ids()).toEqual(['box', 'code', 'puzzle', 'keychain', 'stamp', 'coaster', 'nameplate', 'material-test']);
    expect(getGenerators().map(({ descriptionKey, titleKey }) => [titleKey, descriptionKey])).toContainEqual([
      'coaster_generator',
      'coaster',
    ]);
    expect(getGenerators().map(({ descriptionKey, titleKey }) => [titleKey, descriptionKey])).toContainEqual([
      'nameplate_generator',
      'nameplate',
    ]);
  });

  test('on phones they follow Stamp; the 2D material test stays hidden', () => {
    expect(ids({ isMobile: true })).toEqual(['box', 'code', 'puzzle', 'keychain', 'stamp', 'coaster', 'nameplate']);
  });

  test('inner engraving offers none of the 2D recipes', () => {
    expect(ids({ isInnerEngraving: true })).toEqual(['material-test']);
  });

  test.each(['coaster', 'nameplate'])('%s opens its own recipe, loaded on demand', (id) => {
    mockOpenRecipeGenerator.mockResolvedValue(undefined);
    getGenerators()
      .find((generator) => generator.id === id)!
      .onClick();

    expect(mockOpenRecipeGenerator).toHaveBeenCalledTimes(1);
    expect(mockOpenRecipeGenerator).toHaveBeenCalledWith(id);
    mockOpenRecipeGenerator.mockClear();
  });

  test.each(['coaster', 'nameplate'])('%s has a Tools menu item that starts disabled and is off in 3D', (id) => {
    const menuId = getGeneratorMenuId(id);

    expect(menuId).toBe(`GENERATOR_${id.toUpperCase()}`);
    expect(MENU_ITEMS).toContain(menuId);
    expect(INNER_ENGRAVING_DISABLED_MENU_ITEMS).toContain(menuId);
  });
});
