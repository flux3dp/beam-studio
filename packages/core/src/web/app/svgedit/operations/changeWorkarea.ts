import { getAddOnInfo } from '@core/app/constants/addOn';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';
import {
  changeDocumentStoreValue,
  changeMultipleDocumentStoreValues,
  useDocumentStore,
} from '@core/app/stores/documentStore';
import history from '@core/app/svgedit/history/history';
import { toggleModuleAfterWorkareaChange } from '@core/helpers/layer/layer-config-helper';
import { regulateAllLayersDpi } from '@core/helpers/layer/regulateAllLayersDpi';
import type { ICommand } from '@core/interfaces/IHistory';
import type { DocumentState } from '@core/interfaces/Preference';

/** Document add-on flags left on that the new work area has no add-on for. */
const unsupportedAddOns = (workarea: WorkAreaModel): Partial<DocumentState> => {
  const addOnInfo = getAddOnInfo(workarea);
  const state = useDocumentStore.getState();
  const patch: Partial<DocumentState> = {};

  if (state.rotary_mode && !addOnInfo.rotary) patch.rotary_mode = false;

  if (state['pass-through'] && !addOnInfo.passThrough) patch['pass-through'] = false;

  if (state['auto-feeder'] && !addOnInfo.autoFeeder) patch['auto-feeder'] = false;

  if (state.borderless && !addOnInfo.openBottom) patch.borderless = false;

  if (state['enable-diode'] && !addOnInfo.hybridLaser) patch['enable-diode'] = false;

  if (state['enable-autofocus'] && !addOnInfo.autoFocus) patch['enable-autofocus'] = false;

  return patch;
};

export const changeWorkarea = (workarea: WorkAreaModel, opts: { toggleModule?: boolean } = {}): ICommand => {
  const { toggleModule = true } = opts;
  const cmd = new history.BatchCommand('Change Workarea');

  cmd.addSubCommand(changeDocumentStoreValue('workarea', workarea));

  // e.g. rotary left on for another machine, then accepting the device prompt to switch to BeamGo
  const patch = unsupportedAddOns(workarea);

  if (Object.keys(patch).length > 0) changeMultipleDocumentStoreValues(patch, { parentCmd: cmd });

  regulateAllLayersDpi(workarea, { parentCmd: cmd });

  const postWorkareaChange = () => {
    if (toggleModule) toggleModuleAfterWorkareaChange();
  };

  postWorkareaChange();
  cmd.onAfter = () => postWorkareaChange();

  return cmd;
};

export default changeWorkarea;
