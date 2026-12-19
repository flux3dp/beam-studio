import React, { memo, useCallback, useId } from 'react';

import { Switch } from 'antd';

import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import { useIsMobile } from '@core/app/stores/screenStore';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useI18n from '@core/helpers/useI18n';

import styles from './ImageOptions.module.scss';
import SettingHelp from './SettingHelp';

interface Props {
  changeAttribute: (changes: { [key: string]: boolean | number | string }) => void;
  generateImageData: (isShading: boolean, threshold: number) => Promise<string>;
  isGradient: boolean;
}

const GradientBlock = ({ changeAttribute, generateImageData, isGradient }: Props): React.JSX.Element => {
  const { shading: label, shading_desc: description } = useI18n().beambox.right_panel.object_panel.option_panel;
  const isMobile = useIsMobile();
  const descriptionId = useId();

  const handleGradientClick = useCallback(
    async (newVal: boolean) => {
      const threshold = newVal ? 254 : 128;
      const pngBase64 = await generateImageData(newVal, threshold);

      changeAttribute({
        'data-shading': newVal,
        'data-threshold': threshold,
        'xlink:href': pngBase64,
      });
      layerManager.checkGradient();
    },
    [changeAttribute, generateImageData],
  );

  return isMobile ? (
    <ObjectPanelItem.Item
      content={
        <>
          <Switch aria-describedby={descriptionId} aria-label={label} checked={isGradient} />
          <SettingHelp description={description} descriptionId={descriptionId} isMobile label={label} />
        </>
      }
      id="gradient"
      label={label}
      onClick={() => handleGradientClick(!isGradient)}
    />
  ) : (
    <div className={styles['option-block']} key="gradient">
      <div className={styles.label}>
        {label}
        <SettingHelp description={description} descriptionId={descriptionId} label={label} />
      </div>
      <Switch
        aria-describedby={descriptionId}
        aria-label={label}
        checked={isGradient}
        onChange={handleGradientClick}
        size="small"
      />
    </div>
  );
};

export default memo(GradientBlock);
