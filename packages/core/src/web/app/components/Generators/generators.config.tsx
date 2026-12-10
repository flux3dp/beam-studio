import React from 'react';

import dialogCaller from '@core/app/actions/dialog-caller';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import GeneratorIcons from '@core/app/icons/generator/GeneratorIcons';
import type { ILang } from '@core/interfaces/ILang';
import type { KeysWithType } from '@core/interfaces/utils';

import { showKeyChainGenerator } from '../dialogs/KeyChainGenerator';
import { showPuzzleGenerator } from '../dialogs/PuzzleGenerator';
import { showStampGenerator } from '../dialogs/StampGenerator';

import showMaterialTestGenerator from './showMaterialTestGenerator';

export interface GeneratorConfig {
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
        icon: <GeneratorIcons.Material />,
        id: 'material-test',
        onClick: () => showMaterialTestGenerator(true),
        titleKey: 'material_test_generator',
      },
    ];
  }

  return [
    {
      icon: <GeneratorIcons.Box />,
      id: 'box',
      onClick: () => dialogCaller.showBoxGen(),
      titleKey: 'box_generator',
    } as const,
    {
      icon: <GeneratorIcons.Code />,
      id: 'code',
      onClick: () => dialogCaller.showCodeGenerator(),
      titleKey: 'code_generator',
    } as const,
    {
      icon: <GeneratorIcons.Puzzle />,
      id: 'puzzle',
      onClick: () => showPuzzleGenerator(),
      titleKey: 'puzzle_generator',
    } as const,
    {
      icon: <GeneratorIcons.Keychain />,
      id: 'keychain',
      onClick: () => showKeyChainGenerator(),
      titleKey: 'keychain_generator',
    } as const,
    {
      icon: <GeneratorIcons.Stamp />,
      id: 'stamp',
      onClick: () => showStampGenerator(),
      titleKey: 'stamp_generator',
    } as const,
    {
      icon: <GeneratorIcons.Material />,
      id: 'material-test',
      onClick: () => showMaterialTestGenerator(false),
      titleKey: 'material_test_generator',
      visible: !isMobile,
    } as const,
  ].filter((generator) => generator.visible !== false);
};
