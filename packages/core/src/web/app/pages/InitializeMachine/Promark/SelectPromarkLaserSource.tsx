import React, { useState } from 'react';

import type { RadioChangeEvent } from 'antd';
import { Radio } from 'antd';

import {
  getDefaultPromarkWorkarea,
  getPromarkWorkareaOptions,
  laserSourceWattMap,
  LaserType,
  laserTypes,
} from '@core/app/constants/promark-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { checkFpm1UV } from '@core/helpers/checkFeature';
import { setPromarkInfo } from '@core/helpers/device/promark/promark-info';
import useI18n from '@core/helpers/useI18n';
import type { PromarkInfo } from '@core/interfaces/Promark';

import SetupGuide from '../Components/SetupGuide';
import SetupPageLayout from '../Components/SetupPageLayout';

import styles from './SelectPromarkLaserSource.module.scss';

export default function ChoosePromarkLaserSource(): React.JSX.Element {
  const { initialize: t } = useI18n();
  const [laserSource, setLaserSource] = useState('');
  const [workarea, setWorkarea] = useState(0);
  const promarkSafe = useDocumentStore((state) => !!state['workarea-annotation']?.fpm1?.safe);

  const getSelectedPromarkInfo = (value: string): PromarkInfo => {
    const [source, watt] = value.split('-') as [keyof typeof laserSourceWattMap, string];

    return { laserType: LaserType[source], watt: Number(watt) } as PromarkInfo;
  };
  // before a source is picked, the Desktop / MOPA sizes are shown
  const generateWorkareaOptions = () =>
    getPromarkWorkareaOptions(laserSource ? getSelectedPromarkInfo(laserSource).laserType : LaserType.Desktop).map(
      (area) => ({ label: `${area}x${area}`, value: area }),
    );

  const renderLaserSourceRadio = (source: keyof typeof laserSourceWattMap) => (
    <div className={styles.group} key={source}>
      {laserSourceWattMap[source].map((watt) => (
        <Radio key={watt} value={`${source}-${watt}`}>
          <span>{source}</span> <span className={styles.watts}>- {watt}W</span>
        </Radio>
      ))}
    </div>
  );

  const onLaserSourceChange = ({ target: { value } }: RadioChangeEvent) => {
    setLaserSource(value);
    setWorkarea(getDefaultPromarkWorkarea(getSelectedPromarkInfo(value)));
  };
  const onWorkareaChange = (e: RadioChangeEvent) => setWorkarea(e.target.value);

  const handleNext = () => {
    const { 'customized-dimension': customizedDimension, set } = useDocumentStore.getState();
    const promarkInfo = getSelectedPromarkInfo(laserSource);

    set('customized-dimension', {
      ...customizedDimension,
      fpm1: { height: workarea, width: workarea },
    });

    setPromarkInfo(promarkInfo);

    window.location.hash = `#/initialize/connect/promark-settings`;
  };

  return (
    <SetupPageLayout
      buttons={[{ disabled: !laserSource, label: t.next, onClick: handleNext, primary: true }]}
      onBack={() => window.history.back()}
      step="promark"
    >
      <SetupGuide
        media={
          <img
            className={styles.image}
            draggable="false"
            src={promarkSafe ? 'core-img/init-panel/promark-safe-real.png' : 'core-img/init-panel/promark-real.png'}
          />
        }
        title={t.promark.select_laser_source}
      >
        <Radio.Group className={styles.sources} onChange={onLaserSourceChange} value={laserSource}>
          {laserTypes.filter((type) => type !== 'UV' || checkFpm1UV()).map(renderLaserSourceRadio)}
        </Radio.Group>
        <div className={styles.subtitle}>{t.promark.select_workarea}</div>
        <Radio.Group
          className={styles.areas}
          onChange={onWorkareaChange}
          options={generateWorkareaOptions()}
          value={workarea}
        />
      </SetupGuide>
    </SetupPageLayout>
  );
}
