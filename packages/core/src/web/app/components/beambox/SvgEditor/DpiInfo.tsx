import React, { type ReactNode } from 'react';

import { pick } from 'remeda';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/shallow';

import { laserModules } from '@core/app/constants/layer-module/layer-modules';
import { dpiValueMap } from '@core/app/constants/resolutions';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import useI18n from '@core/helpers/useI18n';

import styles from './DpiInfo.module.scss';

const DpiInfo = (): ReactNode => {
  const lang = useI18n().resolution;
  const { dpi, module } = useConfigPanelStore(useShallow(pick(['dpi', 'module'])));

  if (!laserModules.has(module.value)) return null;

  const readout = sprintf(lang.readout ?? '%(title)s: %(dpi)s DPI', { dpi: dpiValueMap[dpi.value], title: lang.title });

  const [label, value] = readout.split(/( ?\d+ DPI)$/);

  return (
    <div className={styles.container}>
      {label}
      <span className={styles.value}>{value}</span>
    </div>
  );
};

export default DpiInfo;
