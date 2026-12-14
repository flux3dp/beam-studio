import type { ReactNode } from 'react';
import React, { useState } from 'react';

import { Checkbox, Switch } from 'antd';

import ConfigPanelIcons from '@core/app/icons/config-panel/ConfigPanelIcons';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { writeData } from '@core/helpers/layer/layer-config-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import ObjectPanelItem from '../ObjectPanelItem';

import GuideLabel from './guide/GuideLabel';
import initState from './initState';
import styles from './WhiteInkCheckbox.module.scss';
import WhiteInkSettingsModal from './WhiteInkSettingsModal';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

interface Props {
  type?: 'default' | 'modal' | 'panel-item';
}

// TODO: add test
const WhiteInkCheckbox = ({ type = 'default' }: Props): ReactNode => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;

  const [showModal, setShowModal] = useState(false);
  const { change, wInk } = useConfigPanelStore();
  const { value } = wInk;

  if (type === 'modal') {
    return null;
  }

  const handleChange = (checked: boolean) => {
    const newVal = (checked ? 1 : -1) * Math.abs(value);

    change({ wInk: newVal });

    const batchCmd = new history.BatchCommand('Change white ink toggle');

    layerManager.getSelectedLayers().forEach((layerName) => writeData(layerName, 'wInk', newVal, { batchCmd }));
    batchCmd.onAfter = initState;
    svgCanvas.addCommandToHistory(batchCmd);
  };

  return (
    <>
      {type === 'default' ? (
        <div className={styles.panel}>
          <GuideLabel htmlFor="white-ink-enabled" title={t.white_ink} topic="whiteInk" />
          <Checkbox
            checked={value > 0}
            className="white-ink-checkbox"
            id="white-ink-enabled"
            onChange={(e) => handleChange(e.target.checked)}
          />
          {value > 0 && (
            <button
              aria-label={t.white_ink_settings}
              className={styles.setting}
              onClick={() => setShowModal(true)}
              type="button"
            >
              <ConfigPanelIcons.Settings aria-hidden />
            </button>
          )}
        </div>
      ) : (
        <>
          <ObjectPanelItem.Divider />
          <ObjectPanelItem.Item
            content={<Switch checked={value > 0} />}
            id="white_ink"
            label={t.white_ink}
            onClick={() => handleChange(value < 0)}
          />
          {value > 0 && (
            <ObjectPanelItem.Item
              content={
                <div className={styles.icon}>
                  <ConfigPanelIcons.Settings />
                </div>
              }
              id="white_ink_setting"
              label={lang.settings.caption}
              onClick={() => setShowModal(true)}
            />
          )}
        </>
      )}
      {showModal && <WhiteInkSettingsModal onClose={() => setShowModal(false)} />}
    </>
  );
};

export default WhiteInkCheckbox;
