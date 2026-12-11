import { createElement } from 'react';

import { addDialogComponent, popDialogById } from '@core/app/actions/dialog-controller';
import ErrorReportingConsent from '@core/app/components/dialogs/ErrorReportingConsent';
import storage from '@core/implementations/storage';

import sentryHelper from '../sentry-helper';

const DIALOG_ID = 'ask-sentry';

export const askAndInitSentry = async (): Promise<void> => {
  if (storage.get('enable-sentry') !== null) return;

  // On direct entry the editor's mount effect runs before the parent dialog host subscribes.
  await Promise.resolve();

  const enabled = await new Promise<boolean>((onAnswer) => {
    addDialogComponent(DIALOG_ID, createElement(ErrorReportingConsent, { onAnswer }));
  });

  popDialogById(DIALOG_ID);
  storage.set('enable-sentry', enabled);

  if (enabled) sentryHelper.initSentry();
};

export default askAndInitSentry;
