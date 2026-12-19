import React from 'react';

import dialogCaller from '@core/app/actions/dialog-caller';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import type { ILang } from '@core/interfaces/ILang';
import type { KeysWithType } from '@core/interfaces/utils';

import { showKeyChainGenerator } from '../dialogs/KeyChainGenerator';
import { showPuzzleGenerator } from '../dialogs/PuzzleGenerator';
import openRecipeGenerator from '../dialogs/RecipeGenerator/open';
import { showStampGenerator } from '../dialogs/StampGenerator';

import type { GeneratorId } from './GeneratorArtwork';
import GeneratorArtwork from './GeneratorArtwork';
import showMaterialTestGenerator from './showMaterialTestGenerator';

export interface GeneratorConfig {
  descriptionKey: KeysWithType<ILang['generators']['descriptions'], string>;
  icon: React.ReactNode;
  id: GeneratorId;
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

const artwork = (id: GeneratorId) => ({ icon: <GeneratorArtwork id={id} />, id });

export const getGenerators = ({
  isInnerEngraving = false,
  isMobile = false,
}: GetGeneratorsOptions = {}): GeneratorConfig[] => {
  if (isInnerEngraving) {
    return [
      {
        descriptionKey: 'material_test',
        ...artwork('material-test'),
        onClick: () => showMaterialTestGenerator(true),
        titleKey: 'material_test_generator',
      },
    ];
  }

  const generators: GeneratorConfig[] = [
    {
      descriptionKey: 'box',
      ...artwork('box'),
      onClick: () => dialogCaller.showBoxGen(),
      titleKey: 'box_generator',
    },
    {
      descriptionKey: 'code',
      ...artwork('code'),
      onClick: () => dialogCaller.showCodeGenerator(),
      titleKey: 'code_generator',
    },
    {
      descriptionKey: 'puzzle',
      ...artwork('puzzle'),
      onClick: () => showPuzzleGenerator(),
      titleKey: 'puzzle_generator',
    },
    {
      descriptionKey: 'keychain',
      ...artwork('keychain'),
      onClick: () => showKeyChainGenerator(),
      titleKey: 'keychain_generator',
    },
    {
      descriptionKey: 'stamp',
      ...artwork('stamp'),
      onClick: () => showStampGenerator(),
      titleKey: 'stamp_generator',
    },
    {
      descriptionKey: 'coaster',
      ...artwork('coaster'),
      onClick: () => void openRecipeGenerator('coaster'),
      titleKey: 'coaster_generator',
    },
    {
      descriptionKey: 'nameplate',
      ...artwork('nameplate'),
      onClick: () => void openRecipeGenerator('nameplate'),
      titleKey: 'nameplate_generator',
    },
    {
      descriptionKey: 'material_test',
      ...artwork('material-test'),
      onClick: () => showMaterialTestGenerator(false),
      titleKey: 'material_test_generator',
      visible: !isMobile,
    },
    {
      descriptionKey: 'gradient_calibration',
      ...artwork('gradient-calibration'),
      onClick: () =>
        void import('./GradientCalibration').then(({ showGradientCalibrationGenerator }) =>
          showGradientCalibrationGenerator(),
        ),
      titleKey: 'gradient_calibration_generator',
      visible: !isMobile,
    },
  ];

  return generators.filter((generator) => generator.visible !== false);
};

/** Tools > Generators menu item id of a generator, e.g. `material-test` -> `GENERATOR_MATERIAL_TEST`. */
export const getGeneratorMenuId = (generatorId: string): string =>
  `GENERATOR_${generatorId.toUpperCase().replaceAll('-', '_')}`;
