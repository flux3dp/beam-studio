import { create } from 'zustand';
import { combine, subscribeWithSelector } from 'zustand/middleware';

import { TabEvents } from '@core/app/constants/ipcEvents';
import communicator from '@core/implementations/communicator';
import storage from '@core/implementations/storage';
import type { IBatchCommand, ICommand } from '@core/interfaces/IHistory';
import type { BeamboxPreference, DocumentState, DocumentStateKey } from '@core/interfaces/Preference';

import beamboxPreference from '../actions/beambox/beambox-preference';
import { getAddOnInfo } from '../constants/addOn';
import { changeBeamboxPreferenceValue } from '../svgedit/history/beamboxPreferenceCommand';
import history, { BaseHistoryCommand } from '../svgedit/history/history';

export type DocumentStore = DocumentState & {
  reload: () => void;
  set: <K extends keyof DocumentState>(key: K, value: DocumentState[K]) => void;
  update: (payload: Partial<DocumentState>) => void;
};

const getInitDocumentStore = (): DocumentState => {
  const preference = storage.get('beambox-preference', false) as BeamboxPreference;
  const defaultWorkarea = preference.model;
  const addOnInfo = getAddOnInfo(defaultWorkarea);
  const isAutofocusEnabled = Boolean(preference['default-autofocus'] && addOnInfo.autoFocus);
  const isDiodeEnabled = Boolean(preference['default-diode'] && addOnInfo.hybridLaser);
  const isBorderlessEnabled = Boolean(preference['default-borderless'] && addOnInfo.openBottom);
  const isRotaryEnabled = Boolean(preference.rotary_mode && addOnInfo.rotary);
  // Not normalized here: the helper reads this store and PromarkInfo, so callers combine the
  // document toggle with the current machine capability.
  const isInnerEngravingEnabled = Boolean(preference['inner-engraving']);

  // Write default values to BeamboxPreference, may not need because the value will always reset by getInitDocumentStore
  beamboxPreference.write('workarea', defaultWorkarea, false);
  beamboxPreference.write('enable-autofocus', isAutofocusEnabled, false);
  beamboxPreference.write('enable-diode', isDiodeEnabled, false);
  beamboxPreference.write('borderless', isBorderlessEnabled, false);
  beamboxPreference.write('rotary_mode', isRotaryEnabled, false);
  beamboxPreference.write('inner-engraving', isInnerEngravingEnabled, false);
  beamboxPreference.write('workarea-annotation', preference['model-annotation'] ?? {}, false);

  return {
    'auto-feeder': preference['auto-feeder'],
    'auto-feeder-height': preference['auto-feeder-height'],
    'auto-feeder-scale': preference['auto-feeder-scale'],
    auto_shrink: preference.auto_shrink,
    borderless: isBorderlessEnabled,
    'customized-dimension': preference['customized-dimension'],
    'enable-4c': preference['enable-4c'],
    'enable-4c-prespray-area': preference['enable-4c-prespray-area'],
    'enable-1064': preference['enable-1064'],
    'enable-autofocus': isAutofocusEnabled,
    'enable-diode': isDiodeEnabled,
    'enable-job-origin': preference['enable-job-origin'],
    'extend-rotary-workarea': preference['extend-rotary-workarea'],
    'frame-before-start': preference['frame-before-start'],
    'inner-engraving': isInnerEngravingEnabled,
    // material settings are document-local preferences; selected values are converted into the
    // refraction and engravable-Z parameters sent to swiftray during export
    'inner-engraving-base-height': preference['inner-engraving-base-height'] ?? 0,
    'inner-engraving-depth': preference['inner-engraving-depth'],
    'inner-engraving-diameter': preference['inner-engraving-diameter'],
    'inner-engraving-height': preference['inner-engraving-height'],
    'inner-engraving-refractive-index': preference['inner-engraving-refractive-index'],
    'inner-engraving-safety-margin': preference['inner-engraving-safety-margin'],
    'inner-engraving-shape': preference['inner-engraving-shape'],
    'inner-engraving-width': preference['inner-engraving-width'],
    'inner-engraving-x': preference['inner-engraving-x'],
    'inner-engraving-y': preference['inner-engraving-y'],
    'job-origin': preference['job-origin'],
    'pass-through': preference['pass-through'],
    'pass-through-height': preference['pass-through-height'],
    prespray_times: Number(preference['prespray_times']) || 3,
    'promark-safety-door': preference['promark-safety-door'],
    'promark-start-button': preference['promark-start-button'],
    'rotary-chuck-obj-d': preference['rotary-chuck-obj-d'],
    'rotary-mirror': preference['rotary-mirror'],
    'rotary-overlap': preference['rotary-overlap'],
    'rotary-scale': preference['rotary-scale'],
    'rotary-split': preference['rotary-split'],
    'rotary-type': preference['rotary-type'],
    'rotary-y': preference['rotary-y'],
    rotary_mode: isRotaryEnabled,
    skip_prespray: Boolean(preference['skip_prespray']),
    'swap-4c-ink-order': Boolean(preference['swap-4c-ink-order']),
    workarea: defaultWorkarea,
    'workarea-annotation': preference['model-annotation'],
  };
};

/**
 * Document Store stores the states in BeamboxPreference which are not shared by all tabs.
 */
export const useDocumentStore = create(
  subscribeWithSelector<DocumentStore>(
    combine(getInitDocumentStore(), (set) => ({
      reload: () => set(getInitDocumentStore()),

      set: <K extends keyof DocumentState>(key: K, value: DocumentState[K]) => {
        set(() => {
          if (key !== 'rotary-object') beamboxPreference.write(key, value as any, false);

          return { [key]: value };
        });
      },

      update: (payload: Partial<DocumentState>) => {
        set(() => {
          for (const [key, value] of Object.entries(payload)) {
            if (key !== 'rotary-object') beamboxPreference.write(key as DocumentStateKey, value as any, false);
          }

          return payload;
        });
      },
    })),
  ),
);

communicator.on(TabEvents.ReloadSettings, () => {
  useDocumentStore.getState().reload();
});

export class SingleDocumentStoreCommand<Key extends DocumentStateKey> extends BaseHistoryCommand implements ICommand {
  elements = () => [];

  type = () => 'SingleDocumentStoreCommand';

  constructor(
    private key: Key,
    private oldValue: DocumentState[Key],
    private newValue: DocumentState[Key],
  ) {
    super();
  }

  doApply = (): void => {
    useDocumentStore.getState().set(this.key, this.newValue);
  };

  doUnapply = (): void => {
    useDocumentStore.getState().set(this.key, this.oldValue);
  };
}

export class MultipleDocumentStoreCommand extends BaseHistoryCommand implements ICommand {
  elements = () => [];

  type = () => 'MultipleDocumentStoreCommand';

  constructor(
    private oldValue: Partial<DocumentState>,
    private newValue: Partial<DocumentState>,
  ) {
    super();
  }

  doApply = (): void => {
    useDocumentStore.getState().update(this.newValue);
  };

  doUnapply = (): void => {
    useDocumentStore.getState().update(this.oldValue);
  };
}

export function changeDocumentStoreValue<Key extends DocumentStateKey>(
  key: Key,
  value: DocumentState[Key],
  { changeBeamboxPreference = true, parentCmd }: { changeBeamboxPreference?: boolean; parentCmd?: IBatchCommand } = {},
): ICommand {
  const store = useDocumentStore.getState();
  const oldValue = store[key];

  store.set(key, value);

  let cmd: ICommand = new SingleDocumentStoreCommand(key, oldValue, value);

  if (changeBeamboxPreference && key !== 'rotary-object') {
    const batchCmd = new history.BatchCommand();

    batchCmd.addSubCommand(cmd);
    changeBeamboxPreferenceValue(key, value as any, { parentCmd: batchCmd, shouldNotifyChanges: false });
    cmd = batchCmd;
  }

  if (parentCmd) parentCmd.addSubCommand(cmd);

  return cmd;
}

export function changeMultipleDocumentStoreValues(
  payload: Partial<DocumentState>,
  { changeBeamboxPreference = true, parentCmd }: { changeBeamboxPreference?: boolean; parentCmd?: IBatchCommand } = {},
): ICommand {
  const store = useDocumentStore.getState();
  const oldValues = Object.fromEntries(Object.entries(payload).map(([key]) => [key, store[key as DocumentStateKey]]));

  store.update(payload);

  let cmd: ICommand = new MultipleDocumentStoreCommand(oldValues, payload);

  if (changeBeamboxPreference) {
    const batchCmd = new history.BatchCommand();

    batchCmd.addSubCommand(cmd);
    for (const [key, value] of Object.entries(payload)) {
      if (key === 'rotary-object') continue;

      changeBeamboxPreferenceValue(key as DocumentStateKey, value as any, {
        parentCmd: batchCmd,
        shouldNotifyChanges: false,
      });
    }
    cmd = batchCmd;
  }

  if (parentCmd) parentCmd.addSubCommand(cmd);

  return cmd;
}
