import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AnnotatedWorkareaModel } from '@core/app/constants/workarea-constants';
import { useInitializeMachineStore } from '@core/app/pages/InitializeMachine/store';
import { isMobile } from '@core/app/stores/screenStore';
import { checkFpm1 } from '@core/helpers/checkFeature';
import { decodeWorkareaAnnotation } from '@core/helpers/device/workarea-annotation';
import { hashMap } from '@core/helpers/hashHelper';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import SetupPageLayout from './Components/SetupPageLayout';
import DiscoveredMachines from './ConnectMachineIp/components/DiscoveredMachines';
import { laserModelItems, promarkModelItems } from './modelItems';
import styles from './SelectMachineModel.module.scss';
import { isFirstRun } from './utils/exitSetup';
import { clearSetupProgress } from './utils/setupProgress';

/**
 * One flat list of machines. The model picked here only chooses which guide to show; the settings are
 * taken from the machine that actually connects, so a wrong pick cannot break the setup.
 */
const SelectMachineModel = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.initialize;
  const modelList = useMemo(
    () => (!isMobile() && checkFpm1() ? [...laserModelItems, ...promarkModelItems] : laserModelItems),
    [],
  );

  // On the desktop app's first run, machines already found on the network are offered above the models
  const showsFound = useMemo(() => !isWeb() && isFirstRun(), []);
  const [foundCount, setFoundCount] = useState(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusTitle = useCallback(() => titleRef.current?.focus(), []);

  // Back at the picker the setup starts afresh: the first-run Home page stops offering to continue it
  useEffect(() => clearSetupProgress(), []);

  // A found machine skips the guides: its address is known, so it goes straight to its connection test
  const handleSelectFound = ({ ipaddr, model, uuid }: IDeviceInfo) => {
    const store = useInitializeMachineStore.getState();

    store.set('pickedDevice', { ipaddr, uuid });
    store.set('modelAnnotation', {});
    window.location.hash = `#/initialize/connect/connect-machine-ip?${new URLSearchParams({ model, via: 'found' })}`;
  };

  const handleSelect = (model: AnnotatedWorkareaModel) => {
    const { annotation, workarea } = decodeWorkareaAnnotation(model);

    useInitializeMachineStore.getState().set('modelAnnotation', annotation);

    if (workarea === 'fpm1') {
      window.location.hash = `#/initialize/connect/connect-usb?model=fpm1`;

      return;
    }

    window.location.hash = `#/initialize/connect/select-connection-type?model=${model}`;
  };

  return (
    <SetupPageLayout
      // On first run this page follows the welcome screen, which is also where the language is chosen.
      // Opened from the editor there is nothing before it: "Cancel" is the way out.
      onBack={
        isFirstRun()
          ? () => {
              window.location.hash = hashMap.root;
            }
          : undefined
      }
      showExit
      step="machine"
    >
      <div className={styles.container}>
        {showsFound ? (
          <>
            {/* focusable only from code: where focus goes when the last found machine disappears */}
            <h1 className={styles.title} ref={titleRef} tabIndex={-1}>
              {lang.select_device.select_device}
            </h1>
            <DiscoveredMachines
              inModelPicker
              onCountChange={setFoundCount}
              onFocusLost={focusTitle}
              onSelect={handleSelectFound}
            />
            {foundCount > 0 && <h2 className={styles.subtitle}>{t.select_machine_type}</h2>}
          </>
        ) : (
          <h1 className={styles.title}>{t.select_machine_type}</h1>
        )}
        <p className={styles.hint}>{t.select_machine_hint}</p>
        <div className={styles.btns}>
          {modelList.map(({ imageSrc, label, model }) => (
            <button className={styles.btn} key={model} onClick={() => handleSelect(model)} type="button">
              <img alt="" className={styles.image} draggable="false" src={imageSrc} />
              <span className={styles.label}>{label}</span>
            </button>
          ))}
        </div>
        {isWeb() && (
          <p className={styles.note}>
            {t.promark_desktop_only}
            <button className={styles.link} onClick={() => browser.open(lang.topbar.menu.link.downloads)} type="button">
              {t.download_desktop_app}
            </button>
          </p>
        )}
      </div>
    </SetupPageLayout>
  );
};

export default SelectMachineModel;
