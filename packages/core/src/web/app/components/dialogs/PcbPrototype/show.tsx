import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';

const id = 'pcb-prototype';

export async function showPcb(files: File[] = []): Promise<void> {
  const { default: PcbPrototype } = await import('./index');

  if (!isIdExist(id)) addDialogComponent(id, <PcbPrototype initialFiles={files} onClose={() => popDialogById(id)} />);
}
