import React, { memo } from 'react';

import { Collapse, ConfigProvider } from 'antd';
import { pick } from 'remeda';
import { useShallow } from 'zustand/shallow';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { laserModules, LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import isDev from '@core/helpers/is-dev';

import styles from './AdvancedBlock.module.scss';
import Backlash from './Backlash';
import BlendKWithCmyBlock from './BlendKWithCmyBlock';
import ColorAdvancedSettingButton from './ColorAdvancedSetting/ColorAdvancedSettingButton';
import LaserDevOptions from './LaserDevOptions';
import MinPadding from './MinPadding';
import NozzleBlock from './NozzleBlock';
import PrintingPaddingBlock from './PrintingPaddingBlock';
import QPulseWidthBlock from './QPulseWidthBlock';
import RefreshThresholdBlock from './RefreshThresholdBlock';
import SCurveBlock from './SCurveBlock';
import { hasHighQualitySettings } from './sideEffects';
import WhiteInkCheckbox from './WhiteInkCheckbox';

interface Props {
  type?: 'default' | 'modal' | 'panel-item';
}

// Dev-only settings, so the label is not translated
const DevBlock = ({ type = 'default' }: Props): React.ReactNode => {
  const { fullcolor, highQuality, module } = useConfigPanelStore(
    useShallow(pick(['fullcolor', 'highQuality', 'module'])),
  );
  const workarea = useWorkarea();
  const isCustomBacklashEnabled = useGlobalPreferenceStore((state) => state['enable-custom-backlash']);

  if (!isDev()) return null;

  const isLaser = laserModules.has(module.value);
  const isPrinting = printingModules.has(module.value);
  // AdvancedBlock already shows one-way engraving, backlash and min padding then
  const inAdvanced = highQuality.value && !highQuality.hasMultiValue && hasHighQualitySettings(workarea, module.value);
  const contents: React.JSX.Element[] = [];

  if (isPrinting && fullcolor.value) {
    contents.push(
      <WhiteInkCheckbox key="white-ink-checkbox" type={type} />,
      <BlendKWithCmyBlock key="blend-k" type={type} />,
    );
  }

  if (isCustomBacklashEnabled && !inAdvanced) contents.push(<Backlash key="backlash" type={type} />);

  if (isLaser) contents.push(<LaserDevOptions key="laser-dev-options" showOneWay={!inAdvanced} type={type} />);

  // Q pulse width: UV fixes it at 1; QPulseWidthBlock renders only for a UV source (getPromarkLimit
  // has no qPulseWidth limit otherwise)
  if (promarkModels.has(workarea)) contents.push(<QPulseWidthBlock key="q-pulse-width" type={type} />);

  if (!inAdvanced) contents.push(<MinPadding key="min-padding" type={type} />);

  if (isPrinting) contents.push(<PrintingPaddingBlock key="printing-padding-block" type={type} />);

  if (isLaser && (workarea === 'fhx2rf' || workarea === 'fbb2')) {
    contents.push(<SCurveBlock key="s-curve-block" type={type} />);
  }

  if (module.value === LayerModule.PRINTER_4C) {
    contents.push(
      <ColorAdvancedSettingButton key="color-advanced-setting-button" />,
      <RefreshThresholdBlock key="refresh-threshold-block" type={type} />,
      <NozzleBlock key="nozzle-block" type={type} />,
    );
  }

  return (
    <ConfigProvider
      theme={{
        components: {
          Collapse: {
            contentPadding: 0,
            headerPadding: '0 20px',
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
            label: 'Developer Settings',
          },
        ]}
      />
    </ConfigProvider>
  );
};

export default memo(DevBlock);
