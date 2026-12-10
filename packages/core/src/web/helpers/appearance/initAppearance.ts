import { useAppearanceStore } from '@core/app/stores/appearanceStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import isWeb from '@core/helpers/is-web';
import type { Storage } from '@core/interfaces/IStorage';

import { applyAppearanceToDocument, notifyNativeAppearance } from './applyAppearance';
import { APPEARANCE_STORAGE_KEY } from './constants';
import type { AppearanceState } from './resolveAppearance';
import { parseStoredValue, resolveAppearance } from './resolveAppearance';
import { enableStaticAppearanceTheme } from './staticTheme';
import { getSystemPrefersDark, isAppearanceDevEnabled, watchSystemAppearance } from './system';

let dispose: (() => void) | null = null;

/** Another tab of the web app saved or cleared the choice; desktop tabs get StorageValueChanged instead */
const listenToOtherTabs = (): (() => void) => {
  if (!isWeb()) return () => {};

  const handler = (event: StorageEvent): void => {
    if (event.storageArea !== window.localStorage) return;

    // key null: storage was cleared (Reset)
    if (event.key !== APPEARANCE_STORAGE_KEY && event.key !== null) return;

    useStorageStore.setState({ appearance: parseStoredValue(event.newValue) as Storage['appearance'] });
  };

  window.addEventListener('storage', handler);

  return () => window.removeEventListener('storage', handler);
};

const apply = (state: AppearanceState): void => {
  applyAppearanceToDocument(state.effective);
  notifyNativeAppearance(state);
};

/**
 * Resolves the appearance once, before the router's first render, and keeps it current: saved choice
 * (Apply in this tab, a sibling desktop tab's broadcast or another web tab), and the OS signal while the
 * choice is System. A pending Preferences draft is never applied: only saved values reach the storage store.
 *
 * With the development setting off this leaves the document as it is today and only tells the desktop main
 * process to keep its native theme. Returns a function that undoes the subscriptions (tests).
 */
const initAppearance = (): (() => void) => {
  if (dispose) return dispose;

  const isEnabled = isAppearanceDevEnabled();
  const update = (): void =>
    useAppearanceStore.setState(
      resolveAppearance({
        isEnabled,
        stored: useStorageStore.getState().appearance,
        systemPrefersDark: getSystemPrefersDark(),
      }),
    );

  update();

  if (!isEnabled) {
    notifyNativeAppearance(useAppearanceStore.getState());
    dispose = () => {
      dispose = null;
    };

    return dispose;
  }

  apply(useAppearanceStore.getState());
  enableStaticAppearanceTheme();

  const cleanups = [
    // one root and theme change per effective transition; the router is not remounted
    useAppearanceStore.subscribe((state, previous) => {
      if (state.effective !== previous.effective || state.choice !== previous.choice) apply(state);
    }),
    useStorageStore.subscribe((state) => state.appearance, update),
    watchSystemAppearance(update),
    listenToOtherTabs(),
  ];

  dispose = () => {
    cleanups.forEach((cleanup) => cleanup());
    dispose = null;
  };

  return dispose;
};

export default initAppearance;
