import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import React from 'react';

import { fireEvent, render } from '@testing-library/react';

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
  test.each(getGenerators())('$id has a local illustration and falls back if it fails to load', ({ icon, id }) => {
    const { container } = render(<>{icon}</>);
    const image = container.querySelector('img')!;
    const filename = `generators/${id}.webp`;

    expect(image).toHaveAttribute('src', `core-img/${filename}`);
    expect(image).toHaveAttribute('alt', '');
    expect(image.draggable).toBe(false);

    const asset = readFileSync(resolve(__dirname, '../../../assets/img', filename));

    expect(asset.toString('ascii', 8, 12)).toBe('WEBP');
    fireEvent.error(image);
    expect(image).not.toBeInTheDocument();
    expect(container.firstElementChild).toBeInTheDocument();
  });

  test('lists the coaster and nameplate after Stamp and before Material Test', () => {
    expect(ids()).toEqual([
      'box',
      'code',
      'puzzle',
      'keychain',
      'stamp',
      'coaster',
      'nameplate',
      'material-test',
      'gradient-calibration',
    ]);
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
