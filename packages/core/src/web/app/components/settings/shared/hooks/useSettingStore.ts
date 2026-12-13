import { isDeepEqual } from 'remeda';
import { match, P } from 'ts-pattern';
import { create } from 'zustand';
import { combine } from 'zustand/middleware';

import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { setStorage } from '@core/app/stores/storageStore';
import storage from '@core/implementations/storage';
import type { StorageKey } from '@core/interfaces/IStorage';
import type { GlobalPreference, GlobalPreferenceKey } from '@core/interfaces/Preference';

/** One row of the machine IP list as typed, kept while Preferences is open */
export type IpDraftItem = {
  /** Shown under the field after blur or Enter when the text is not an IP address */
  error: boolean;
  id: string;
  value: string;
};

export type State = {
  beamboxPreferenceChanges: Partial<GlobalPreference>;
  configChanges: Partial<Record<StorageKey, any>>;
  /** null until the Connection category first shows the list in this opening of Preferences */
  ipDraft: IpDraftItem[] | null;
};

export type Action = {
  getConfig: (key: StorageKey) => any;
  getPreference: <Key extends GlobalPreferenceKey>(key: Key) => GlobalPreference[Key];
  /** Whether anything staged differs from what is saved (a value changed back is not a change) */
  hasChanges: () => boolean;
  resetChanges: () => void;
  setConfig: (key: StorageKey, value: any) => void;
  setIpDraft: (ipDraft: IpDraftItem[] | null) => void;
  setPreference: <Key extends GlobalPreferenceKey>(key: Key, value: GlobalPreference[Key]) => void;
  /** Writes what is staged; what was written leaves the staging, what failed stays for a retry */
  updateToStorage: () => UpdateResult;
};

export type UpdateResult = { failedKeys: string[] };

export const DEFAULT_CONFIG = {
  auto_check_update: true,
  auto_connect: true,
  'default-units': 'mm',
  'enable-sentry': false,
  guessing_poke: true,
  loop_compensation: 0,
  notification: false,
  'poke-ip-addr': '192.168.1.1',
};

export type DefaultConfig = {
  auto_check_update: boolean;
  auto_connect: boolean;
  'default-units': 'inches' | 'mm';
  'enable-sentry': boolean;
  guessing_poke: boolean;
  loop_compensation: number;
  notification: boolean;
  'poke-ip-addr': string;
};

const configMigrateList = [
  'enable-sentry',
  'notification',
  'auto_check_update',
  'guessing_poke',
  'auto_connect',
] as const;

// The saved value of a config key, as the settings read it (defaults and old formats resolved)
const readStoredConfig = (key: StorageKey): any => {
  const value = storage.get(key) as any;

  return (
    match<any>({ key, value })
      .with({ key: P.string, value: P.nullish }, ({ key }) => {
        const defaultValue = (DEFAULT_CONFIG as any)[key];

        // a key with no default stays unset: storage.set(undefined) throws on electron-store
        if (key in DEFAULT_CONFIG) setStorage(key as StorageKey, defaultValue);

        return defaultValue;
      })
      // migrate old config
      .with({ key: P.union(...configMigrateList), value: P.union(P.number, P.nullish) }, ({ value }) => value === 1)
      .with({ value: P.union('true', 'TRUE') }, () => true)
      .with({ value: P.union('false', 'FALSE') }, () => false)
      .otherwise(({ value }) => value)
  );
};

export const useSettingStore = create<Action & State>(
  combine(
    {
      beamboxPreferenceChanges: {} as State['beamboxPreferenceChanges'],
      configChanges: {} as State['configChanges'],
      ipDraft: null as State['ipDraft'],
    },
    (set, get) => ({
      getConfig: (key) => {
        const { configChanges } = get();

        if (key in configChanges) return configChanges[key];

        return readStoredConfig(key);
      },
      getPreference: <Key extends GlobalPreferenceKey>(key: Key): GlobalPreference[Key] => {
        const { beamboxPreferenceChanges } = get();

        // A staged key has the same value type as the corresponding saved preference.
        if (key in beamboxPreferenceChanges) return beamboxPreferenceChanges[key] as GlobalPreference[Key];

        return useGlobalPreferenceStore.getState()[key];
      },
      hasChanges: () => {
        const { beamboxPreferenceChanges, configChanges, ipDraft } = get();

        // an invalid IP is never staged, but it is still an edit
        if (ipDraft?.some(({ error }) => error)) return true;

        const preference = useGlobalPreferenceStore.getState() as GlobalPreference;

        if (
          Object.entries(beamboxPreferenceChanges).some(
            ([key, value]) => !isDeepEqual(value, preference[key as GlobalPreferenceKey]),
          )
        ) {
          return true;
        }

        return Object.entries(configChanges).some(
          ([key, value]) => !isDeepEqual(value, readStoredConfig(key as StorageKey)),
        );
      },
      resetChanges: () => set({ beamboxPreferenceChanges: {}, configChanges: {}, ipDraft: null }),
      setConfig: (key, value) => set(() => ({ configChanges: { ...get().configChanges, [key]: value } })),
      setIpDraft: (ipDraft) => set({ ipDraft }),
      setPreference: (key, value) =>
        set(() => ({ beamboxPreferenceChanges: { ...get().beamboxPreferenceChanges, [key]: value } })),
      updateToStorage: () => {
        const { beamboxPreferenceChanges, configChanges } = get();
        const failedKeys: string[] = [];
        let failedPreferences: State['beamboxPreferenceChanges'] = {};
        const failedConfig: State['configChanges'] = {};

        // same order as before: global preferences in one go, then each storage key on its own
        try {
          useGlobalPreferenceStore.getState().update(beamboxPreferenceChanges);
        } catch (error) {
          console.error('Failed to update preferences:', error);
          failedPreferences = beamboxPreferenceChanges;
          failedKeys.push(...Object.keys(beamboxPreferenceChanges));
        }

        for (const key in configChanges) {
          try {
            setStorage(key as StorageKey, configChanges[key as StorageKey]);
          } catch (error) {
            console.error(`Failed to save config key '${key}':`, error);
            failedConfig[key as StorageKey] = configChanges[key as StorageKey];
            failedKeys.push(key);
          }
        }

        set({ beamboxPreferenceChanges: failedPreferences, configChanges: failedConfig });

        return { failedKeys };
      },
    }),
  ),
);
