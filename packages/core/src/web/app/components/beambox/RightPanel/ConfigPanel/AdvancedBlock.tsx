import React, { memo, useMemo } from 'react';

import { Collapse, ConfigProvider } from 'antd';
import { useShallow } from 'zustand/react/shallow';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { laserModules, LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import isDev from '@core/helpers/is-dev';
import useI18n from '@core/helpers/useI18n';

import styles from './AdvancedBlock.module.scss';
import AmDensityBlock from './AmDensityBlock';
import AutoFocus from './AutoFocus';
import Backlash from './Backlash';
import CommonLineBlock from './CommonLineBlock';
import CurveEngravingZHighSpeed from './CurveEngravingZHighSpeed';
import Diode from './Diode';
import FocusBlock from './FocusBlock';
import GuideSection from './guide/GuideSection';
import HighQualityBlock from './HighQualityBlock';
import OneWayEngraving from './LaserDevOptions/OneWayEngraving';
import LaserFrequencyBlock from './LaserFrequencyBlock';
import MinPadding from './MinPadding';
import NumberBlock from './NumberBlock';
import RefreshIntervalBlock from './RefreshIntervalBlock';
import ScoreOnlyBlock from './ScoreOnlyBlock';
import { hasHighQualitySettings } from './sideEffects';
import SingleColorBlock from './SingleColorBlock';
import TextureBlock from './TextureBlock';

const AdvancedBlock = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.ReactNode => {
  const { highQuality, module } = useConfigPanelStore();
  const lang = useI18n().beambox.right_panel.laser_panel;
  const workarea = useWorkarea();
  const hasCurveEngraving = useCurveEngravingStore((state) => state.hasData);
  const { addOnInfo, workareaObject } = useMemo(
    () => ({ addOnInfo: getAddOnInfo(workarea), workareaObject: getWorkarea(workarea) }),
    [workarea],
  );
  const isPromark = useMemo(() => promarkModels.has(workarea), [workarea]);
  const { isAutoFocusEnabled, isDiodeEnabled } = useDocumentStore(
    useShallow((state) => ({
      isAutoFocusEnabled: state['enable-autofocus'],
      isDiodeEnabled: state['enable-diode'],
    })),
  );

  // Promark advanced settings are presented as a button + modal (AdvancedSettingButton) instead
  if (isPromark) return null;

  const groups = lang.guide.groups;
  const engraving: React.JSX.Element[] = [];
  const cutting: React.JSX.Element[] = [];
  const optics: React.JSX.Element[] = [];
  const color: React.JSX.Element[] = [];
  const nozzle: React.JSX.Element[] = [];

  if (!printingModules.has(module.value)) {
    if (laserModules.has(module.value) && (workarea === 'fhx2rf' || workarea === 'fbm2')) {
      engraving.push(<HighQualityBlock key="high-quality" type={type} />);

      // Hidden for a selection that mixes high quality and normal layers (the merged value is
      // true then): these blocks write to every selected layer, and a normal layer reads them too
      if (highQuality.value && !highQuality.hasMultiValue && hasHighQualitySettings(workarea, module.value)) {
        engraving.push(
          // the reverse switch stays a dev option
          <OneWayEngraving key="one-way-engraving" showReverse={isDev()} type={type} />,
          <Backlash key="backlash" type={type} />,
          <MinPadding key="min-padding" type={type} />,
        );
      }
    }

    if (hasCurveEngraving) {
      if (workareaObject.curveSpeedLimit?.zRegular) {
        optics.push(<CurveEngravingZHighSpeed key="curve-engraving-z-high-speed" type={type} />);
      }
    } else {
      if (addOnInfo.lowerFocus) {
        optics.push(<FocusBlock isPromark={isPromark} key="focus-block" type={type} />);
      } else if (addOnInfo.autoFocus && isAutoFocusEnabled) {
        optics.push(<AutoFocus key="auto-focus" type={type} />);
      }
    }

    if (addOnInfo.hybridLaser && isDiodeEnabled) {
      optics.push(<Diode key="diode" type={type} />);
    }

    if (laserModules.has(module.value) && !module.hasMultiValue && workarea !== 'fuv1') {
      cutting.push(
        <NumberBlock
          configKey="kerf"
          forceUsePropsUnit
          guide="kerf"
          key="kerf"
          min={0}
          precision={3}
          step={0.01}
          title={lang.kerf}
          type={type}
          unit="mm"
        />,
        <CommonLineBlock key="common-line" type={type} />,
        <ScoreOnlyBlock key="score-only" type={type} />,
      );
    }

    if (workarea !== 'fuv1') {
      engraving.push(<TextureBlock key="texture-block" type={type} />);
    }

    if (workareaObject.defaultLaserFrequency && module.value === LayerModule.LASER_UNIVERSAL) {
      optics.push(<LaserFrequencyBlock key="laser-frequency-block" type={type} />);
    }
  } else {
    if (module.value === LayerModule.PRINTER_4C) {
      color.push(<AmDensityBlock key="am-density-block" type={type} />);
      nozzle.push(<RefreshIntervalBlock key="refresh-interval-block" type={type} />);
    }

    color.push(<SingleColorBlock key="single-color-block" type={type} />);
  }

  const sections = [
    { items: engraving, key: 'engraving' },
    { items: cutting, key: 'cutting' },
    { items: optics, key: 'optics' },
    { items: color, key: 'color' },
    { items: nozzle, key: 'nozzle' },
  ] as const;

  if (sections.every(({ items }) => items.length === 0)) return null;

  return (
    <ConfigProvider
      theme={{
        components: {
          Collapse: {
            contentPadding: 0,
            headerPadding: '4px 16px',
          },
        },
      }}
    >
      <Collapse
        className={styles.container}
        defaultActiveKey={[]}
        ghost
        items={[
          {
            children: (
              <div className={styles.panel} data-field-group>
                {sections.map(({ items, key }) =>
                  items.length ? (
                    <GuideSection key={key} title={groups[key]}>
                      {items}
                    </GuideSection>
                  ) : null,
                )}
              </div>
            ),
            key: '1',
            label: lang.advanced,
          },
        ]}
      />
    </ConfigProvider>
  );
};

export default memo(AdvancedBlock);
