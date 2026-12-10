import { useEffect } from 'react';

import type { AnnotatedWorkareaModel, WorkAreaModel } from '@core/app/constants/workarea-constants';
import { workAreaSet } from '@core/app/constants/workarea-constants';
import { useInitializeMachineStore } from '@core/app/pages/InitializeMachine/store';
import { decodeWorkareaAnnotation, encodeWorkareaAnnotation } from '@core/helpers/device/workarea-annotation';
import storage from '@core/implementations/storage';

import { useEditorSetupFlow } from '../flow/SetupFlowContext';

// Not from exitSetup: finishWithDevice uses this file, and exitSetup pulls in the dialogs
import { isFirstRun } from './firstRun';

export type SetupConnection = 'ether2ether' | 'usb' | 'wifi' | 'wired';

/** Where an interrupted first-run setup can be picked up again from the first-run Home page. */
export interface SetupProgress {
  connection?: SetupConnection;
  /** Model with its variant, e.g. 'fpm1_safe': setup URLs only say 'fpm1' */
  model: AnnotatedWorkareaModel;
  /** Full hash, query string included, of the page to reopen. Always an idle page, never a running test. */
  route: string;
}

const connections = new Set<SetupConnection>(['ether2ether', 'usb', 'wifi', 'wired']);

const isKnownModel = (model: unknown): model is AnnotatedWorkareaModel =>
  typeof model === 'string' && workAreaSet.has(model.split('_')[0] as WorkAreaModel);

const isValidProgress = (value: unknown): value is SetupProgress => {
  if (!value || typeof value !== 'object') return false;

  const { connection, model, route } = value as Partial<SetupProgress>;

  return (
    typeof route === 'string' &&
    route.startsWith('#/initialize/connect/') &&
    isKnownModel(model) &&
    (connection === undefined || connections.has(connection))
  );
};

export const clearSetupProgress = (): void => {
  storage.removeAt('setup-last-route');
};

/** Saved progress of an interrupted first-run setup. Setup opened later from the menu has none. */
export const getSetupProgress = (): null | SetupProgress => {
  if (!isFirstRun()) return null;

  const progress = storage.get('setup-last-route');

  if (!progress) return null;

  if (!isValidProgress(progress)) {
    clearSetupProgress();

    return null;
  }

  return progress;
};

export const saveSetupProgress = (progress: SetupProgress): void => {
  if (!isFirstRun() || !isValidProgress(progress)) return;

  storage.set('setup-last-route', progress);
};

/**
 * Put back the variant chosen on the model picker (Promark Safe+) when it was lost with a reload or a
 * resume: setup URLs only carry the base model.
 */
export const restoreModelAnnotation = (model: AnnotatedWorkareaModel | string): void => {
  const store = useInitializeMachineStore.getState();

  if (Object.keys(store.modelAnnotation).length > 0) return;

  const progress = getSetupProgress();

  if (!progress) return;

  const { annotation, workarea } = decodeWorkareaAnnotation(progress.model);

  if (workarea !== model.split('_')[0] || Object.keys(annotation).length === 0) return;

  store.set('modelAnnotation', annotation);
};

/**
 * Remember the current first-run setup page so the first-run Home page can offer to continue there.
 * `model` is the base model from the URL; the variant is taken from the setup store.
 * A machine added from the editor is never a first-run step to resume.
 */
export const useSaveSetupProgress = (model: null | string, route: string, connection?: SetupConnection): void => {
  const isInEditor = Boolean(useEditorSetupFlow());

  useEffect(() => {
    if (isInEditor || !model || !isFirstRun() || !isKnownModel(model)) return;

    restoreModelAnnotation(model);

    const { modelAnnotation } = useInitializeMachineStore.getState();
    const annotatedModel = encodeWorkareaAnnotation(model as WorkAreaModel, modelAnnotation);

    saveSetupProgress({ connection, model: annotatedModel, route });
  }, [isInEditor, model, route, connection]);
};
