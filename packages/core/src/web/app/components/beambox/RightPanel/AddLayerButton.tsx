import React from 'react';

import Icon from '@ant-design/icons';
import { Tooltip } from 'antd';

import TutorialController from '@core/app/components/tutorials/tutorialController';
import TutorialConstants from '@core/app/constants/tutorial-constants';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { createLayer } from '@core/helpers/layer/layer-helper';
import useI18n from '@core/helpers/useI18n';

import styles from './AddLayerButton.module.scss';

function AddLayerButton({ onAdded }: { onAdded?: (layer: SVGGElement) => void }): React.JSX.Element {
  const lang = useI18n().beambox.right_panel.layer_panel;

  const addNewLayer = (): void => {
    let i = 1;
    let uniqName = `${lang.layers.layer} ${i}`;

    while (layerManager.isLayerNameTaken(uniqName)) {
      i += 1;
      uniqName = `${lang.layers.layer} ${i}`;
    }

    const created = createLayer(uniqName, { initConfig: true });

    if (TutorialController.getNextStepRequirement() === TutorialConstants.ADD_NEW_LAYER) {
      TutorialController.handleNextStep();
    }

    // the key of the new layer, which carries its canvas off the first one
    layerManager.setSelectedLayers([created.name]);
    onAdded?.(created.layer);
  };

  return (
    <Tooltip title={lang.layers.new}>
      {/* the id anchors the new-user tutorial's "add a new layer" step */}
      <button
        aria-label={lang.layers.new}
        className={styles.btn}
        id="add-layer-button"
        onClick={addNewLayer}
        type="button"
      >
        <Icon component={LayerPanelIcons.Add} />
      </button>
    </Tooltip>
  );
}

export default AddLayerButton;
