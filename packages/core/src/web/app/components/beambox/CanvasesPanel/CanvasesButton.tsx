import type { ReactNode } from 'react';
import React from 'react';

import Icon from '@ant-design/icons';

import TabBarIcons from '@core/app/icons/tab-bar/TabBarIcons';
import useI18n from '@core/helpers/useI18n';

import styles from './CanvasesButton.module.scss';
import { openCanvasChooser } from './chooserStore';

/** The phone's way into the canvas chooser from the Layers sheet, so the first Add is reachable */
const CanvasesButton = (): ReactNode => {
  const lang = useI18n().beambox.right_panel.canvas_panel;

  return (
    <button aria-label={lang.canvases} className={styles.button} onClick={openCanvasChooser} type="button">
      <Icon aria-hidden component={TabBarIcons.Canvases} />
    </button>
  );
};

export default CanvasesButton;
