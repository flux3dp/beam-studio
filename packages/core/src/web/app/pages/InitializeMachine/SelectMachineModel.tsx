import React, { useMemo } from 'react';

import type { AnnotatedWorkareaModel } from '@core/app/constants/workarea-constants';
import { useInitializeMachineStore } from '@core/app/pages/InitializeMachine/store';
import { isMobile } from '@core/app/stores/screenStore';
import { checkFpm1 } from '@core/helpers/checkFeature';
import { decodeWorkareaAnnotation } from '@core/helpers/device/workarea-annotation';
import { hashMap } from '@core/helpers/hashHelper';
import isWeb from '@core/helpers/is-web';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import SetupPageLayout from './Components/SetupPageLayout';
import styles from './SelectMachineModel.module.scss';
import { isFirstRun } from './utils/exitSetup';

type ModelItem = {
  imageSrc: string;
  label: string;
  model: AnnotatedWorkareaModel;
};

const laserModels: ModelItem[] = [
  { imageSrc: 'core-img/init-panel/ador-real.png', label: 'Ador', model: 'ado1' },
  { imageSrc: 'core-img/init-panel/beamo-real.webp', label: 'beamo', model: 'fbm1' },
  { imageSrc: 'core-img/init-panel/beamo2-real.webp', label: 'beamo II', model: 'fbm2' },
  { imageSrc: 'core-img/init-panel/beambox-pro-real.png', label: 'Beambox (Pro)', model: 'fbb1p' },
  { imageSrc: 'core-img/init-panel/beambox-2-real.png', label: 'Beambox II', model: 'fbb2' },
  { imageSrc: 'core-img/init-panel/hexa-real.webp', label: 'HEXA', model: 'fhexa1' },
  { imageSrc: 'core-img/init-panel/hexa-rf-real.webp', label: 'HEXA RF', model: 'fhx2rf' },
];

const promarkModels: ModelItem[] = [
  { imageSrc: 'core-img/init-panel/promark-real.png', label: 'Promark', model: 'fpm1' },
  { imageSrc: 'core-img/init-panel/promark-safe-real.png', label: 'Promark (Safe+)', model: 'fpm1_safe' },
];

/**
 * One flat list of machines. The model picked here only chooses which guide to show; the settings are
 * taken from the machine that actually connects, so a wrong pick cannot break the setup.
 */
const SelectMachineModel = (): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.initialize;
  const modelList = useMemo(() => (!isMobile() && checkFpm1() ? [...laserModels, ...promarkModels] : laserModels), []);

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
        <h1 className={styles.title}>{t.select_machine_type}</h1>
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
