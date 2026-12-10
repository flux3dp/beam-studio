import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { getRememberedSettings } from '@core/app/components/Generators/rememberedSettings';

import { KEYCHAIN_CATEGORIES } from './categories';
import KeyChainGenerator from './KeyChainGenerator';
import type { KeyChainState } from './types';
import useKeychainShapeStore from './useKeychainShapeStore';

export const showKeyChainGenerator = () => {
  const DIALOG_ID = 'keychain-generator';

  if (isIdExist(DIALOG_ID)) return;

  useKeychainShapeStore.getState().reset();

  // reopen on the settings of the last import in this tab, while its shape still exists
  const remembered = getRememberedSettings<KeyChainState>('keychain');

  if (remembered && KEYCHAIN_CATEGORIES.some(({ id }) => id === remembered.categoryId)) {
    useKeychainShapeStore.getState().restoreState(remembered);
  }

  addDialogComponent(DIALOG_ID, <KeyChainGenerator onClose={() => popDialogById(DIALOG_ID)} />);
};
