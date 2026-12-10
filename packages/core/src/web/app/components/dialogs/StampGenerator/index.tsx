import React from 'react';

import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import { getRememberedSettings } from '@core/app/components/Generators/rememberedSettings';

import StampGenerator from './StampGenerator';
import { getVisibleTemplates } from './templates';
import type { StampState } from './types';
import useStampStore from './useStampStore';

export const showStampGenerator = () => {
  const DIALOG_ID = 'stamp-generator';

  if (isIdExist(DIALOG_ID)) return;

  // Open on the settings of the last import in this tab while its template is still offered,
  // otherwise on the first circle template (the first category in the bar).
  const templates = getVisibleTemplates();
  const defaultTemplate = templates.find((template) => template.category === 'circle') ?? templates[0];
  const remembered = getRememberedSettings<StampState>('stamp');

  if (remembered && templates.some(({ id }) => id === remembered.templateId)) {
    useStampStore.getState().selectTemplate(remembered.templateId, remembered);
  } else {
    useStampStore.getState().selectTemplate(defaultTemplate.id);
  }

  addDialogComponent(
    DIALOG_ID,
    <StampGenerator
      onClose={() => {
        useStampStore.getState().reset();
        popDialogById(DIALOG_ID);
      }}
    />,
  );
};
