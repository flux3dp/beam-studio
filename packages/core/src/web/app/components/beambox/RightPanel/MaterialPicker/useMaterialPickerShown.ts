import { use } from 'react';

import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { DialogContext } from '@core/app/contexts/DialogContext';
import useWorkarea from '@core/helpers/hooks/useWorkarea';

import { isGuidedContext } from './pickerContext';

/** Dialog id of the new-user tutorial, whose wood steps point at the preset list (tutorial-constants.tsx) */
const NEW_USER_TUTORIAL_ID = 'NEW_USER_TUTORIAL';

/**
 * Whether the parameter panel shows the material picker in its Preset slot instead of the preset
 * list: a laser layer of a supported 2D document, and not while the new-user tutorial runs, which
 * highlights the list and advances only on a preset chosen there.
 */
const useMaterialPickerShown = (module: LayerModuleType | undefined): boolean => {
  const workarea = useWorkarea();
  const { dialogComponents } = use(DialogContext);
  const isTutorialRunning = dialogComponents.some(({ id }) => id === NEW_USER_TUTORIAL_ID);

  return !isTutorialRunning && isGuidedContext(workarea, module);
};

export default useMaterialPickerShown;
