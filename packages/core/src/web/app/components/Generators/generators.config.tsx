import React from 'react';

import dialogCaller from '@core/app/actions/dialog-caller';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import GeneratorIcons from '@core/app/icons/generator/GeneratorIcons';
import type { ILang } from '@core/interfaces/ILang';
import type { KeysWithType } from '@core/interfaces/utils';

import { showKeyChainGenerator } from '../dialogs/KeyChainGenerator';
import { showPuzzleGenerator } from '../dialogs/PuzzleGenerator';
import openRecipeGenerator from '../dialogs/RecipeGenerator/open';
import { showStampGenerator } from '../dialogs/StampGenerator';

import showMaterialTestGenerator from './showMaterialTestGenerator';

export interface GeneratorConfig {
  descriptionKey: KeysWithType<ILang['generators']['descriptions'], string>;
  icon: React.ReactNode;
  id: string;
  onClick: () => void;
  titleKey: KeysWithType<ILang['generators'], string>;
  visible?: boolean;
}

interface GetGeneratorsOptions {
  /** Inner engraving documents only hold 3D objects, so only the generators with a 3D version. */
  isInnerEngraving?: boolean;
  isMobile?: boolean;
  // add workarea for some models that might not need certain generators
  workarea?: WorkAreaModel;
}

export const getGenerators = ({
  isInnerEngraving = false,
  isMobile = false,
}: GetGeneratorsOptions = {}): GeneratorConfig[] => {
  if (isInnerEngraving) {
    return [
      {
        descriptionKey: 'material_test',
        icon: <GeneratorIcons.Material />,
        id: 'material-test',
        onClick: () => showMaterialTestGenerator(true),
        titleKey: 'material_test_generator',
      },
    ];
  }

  return [
    {
      descriptionKey: 'box',
      icon: <GeneratorIcons.Box />,
      id: 'box',
      onClick: () => dialogCaller.showBoxGen(),
      titleKey: 'box_generator',
    } as const,
    {
      descriptionKey: 'code',
      icon: <GeneratorIcons.Code />,
      id: 'code',
      onClick: () => dialogCaller.showCodeGenerator(),
      titleKey: 'code_generator',
    } as const,
    {
      descriptionKey: 'puzzle',
      icon: <GeneratorIcons.Puzzle />,
      id: 'puzzle',
      onClick: () => showPuzzleGenerator(),
      titleKey: 'puzzle_generator',
    } as const,
    {
      descriptionKey: 'keychain',
      icon: <GeneratorIcons.Keychain />,
      id: 'keychain',
      onClick: () => showKeyChainGenerator(),
      titleKey: 'keychain_generator',
    } as const,
    {
      descriptionKey: 'stamp',
      icon: <GeneratorIcons.Stamp />,
      id: 'stamp',
      onClick: () => showStampGenerator(),
      titleKey: 'stamp_generator',
    } as const,
    {
      descriptionKey: 'coaster',
      icon: <GeneratorIcons.Coaster />,
      id: 'coaster',
      onClick: () => void openRecipeGenerator('coaster'),
      titleKey: 'coaster_generator',
    } as const,
    {
      descriptionKey: 'nameplate',
      icon: <GeneratorIcons.Nameplate />,
      id: 'nameplate',
      onClick: () => void openRecipeGenerator('nameplate'),
      titleKey: 'nameplate_generator',
    } as const,
    {
      descriptionKey: 'material_test',
      icon: <GeneratorIcons.Material />,
      id: 'material-test',
      onClick: () => showMaterialTestGenerator(false),
      titleKey: 'material_test_generator',
      visible: !isMobile,
    } as const,
  ].filter((generator) => generator.visible !== false);
};

/** Tools > Generators menu item id of a generator, e.g. `material-test` -> `GENERATOR_MATERIAL_TEST`. */
export const getGeneratorMenuId = (generatorId: string): string =>
  `GENERATOR_${generatorId.toUpperCase().replaceAll('-', '_')}`;
