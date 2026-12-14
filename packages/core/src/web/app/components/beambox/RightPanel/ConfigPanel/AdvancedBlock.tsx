import React, { memo, useMemo } from 'react';

import { Collapse, ConfigProvider } from 'antd';
import { useShallow } from 'zustand/react/shallow';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { laserModules, LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import en from '@core/app/lang/en';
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

  const contents: React.JSX.Element[] = [];

  if (!printingModules.has(module.value)) {
    if (laserModules.has(module.value) && (workarea === 'fhx2rf' || workarea === 'fbm2')) {
      contents.push(<HighQualityBlock key="high-quality" type={type} />);

      // Hidden for a selection that mixes high quality and normal layers (the merged value is
      // true then): these blocks write to every selected layer, and a normal layer reads them too
      if (highQuality.value && !highQuality.hasMultiValue && hasHighQualitySettings(workarea, module.value)) {
        contents.push(
          // the reverse switch stays a dev option
          <OneWayEngraving key="one-way-engraving" showReverse={isDev()} type={type} />,
          <Backlash key="backlash" type={type} />,
          <MinPadding key="min-padding" type={type} />,
        );
      }
    }

    if (hasCurveEngraving) {
      if (workareaObject.curveSpeedLimit?.zRegular) {
        contents.push(<CurveEngravingZHighSpeed key="curve-engraving-z-high-speed" type={type} />);
      }
    } else {
      if (addOnInfo.lowerFocus) {
        contents.push(<FocusBlock isPromark={isPromark} key="focus-block" type={type} />);
      } else if (addOnInfo.autoFocus && isAutoFocusEnabled) {
        contents.push(<AutoFocus key="auto-focus" type={type} />);
      }
    }

    if (addOnInfo.hybridLaser && isDiodeEnabled) {
      contents.push(<Diode key="diode" type={type} />);
    }

    if (laserModules.has(module.value) && !module.hasMultiValue && workarea !== 'fuv1') {
      contents.push(
        <NumberBlock
          configKey="kerf"
          forceUsePropsUnit
          key="kerf"
          min={0}
          precision={3}
          step={0.01}
          title={lang.kerf ?? en.beambox.right_panel.laser_panel.kerf!}
          tooltip={lang.kerf_desc ?? en.beambox.right_panel.laser_panel.kerf_desc}
          type={type}
          unit="mm"
        />,
        <CommonLineBlock key="common-line" type={type} />,
        <ScoreOnlyBlock key="score-only" type={type} />,
      );
    }

    if (workarea !== 'fuv1') {
      contents.push(<TextureBlock key="texture-block" type={type} />);
    }

    if (workareaObject.defaultLaserFrequency && module.value === LayerModule.LASER_UNIVERSAL) {
      contents.push(<LaserFrequencyBlock key="laser-frequency-block" type={type} />);
    }
  } else {
    if (module.value === LayerModule.PRINTER_4C) {
      contents.push(<AmDensityBlock key="am-density-block" type={type} />);
      contents.push(<RefreshIntervalBlock key="refresh-interval-block" type={type} />);
    }

    contents.push(<SingleColorBlock key="single-color-block" type={type} />);
  }

  if (contents.length === 0) return null;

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
                {contents}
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
