import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import type { MultiFileOptions } from '@core/app/svgedit/operations/import/multiFile/types';

import MultiFileImport, { type MultiFileImportProps } from '.';

const id = 'multi-file-import';

export function openMultiFileImport(props: Omit<MultiFileImportProps, 'onClose'>): Promise<MultiFileOptions | null> {
  if (isIdExist(id)) return Promise.resolve(null);

  return new Promise((resolve) => {
    const close = (options: MultiFileOptions | null) => {
      popDialogById(id);
      resolve(options);
    };

    addDialogComponent(id, <MultiFileImport {...props} onClose={close} />);
  });
}
