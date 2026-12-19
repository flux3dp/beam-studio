import React, { memo, use, useCallback, useId, useMemo, useRef } from 'react';

import { ConfigProvider, InputNumber, Slider } from 'antd';
import { Popover } from 'antd-mobile';
import classNames from 'classnames';

import { ObjectPanelContext } from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelContext';
import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import { sliderTheme } from '@core/app/constants/antd-config';
import OptionPanelIcons from '@core/app/icons/option-panel/OptionPanelIcons';
import { useIsMobile } from '@core/app/stores/screenStore';
import { useAsyncTask } from '@core/helpers/hooks/useAsyncTask';
import useI18n from '@core/helpers/useI18n';

import OptionsInput from '../OptionsInput';

import styles from './ImageOptions.module.scss';
import SettingHelp from './SettingHelp';

const config = {
  max: 255,
  min: 1,
  precision: 0,
};

export interface SliderGesture {
  revision?: number;
}

interface Props {
  changeAttribute: (changes: { [key: string]: boolean | number | string }, gesture?: SliderGesture) => void;
  generateImageData: (isShading: boolean, threshold: number) => Promise<string>;
  threshold: number;
}

const ThresholdBlock = ({ changeAttribute, generateImageData, threshold }: Props): React.JSX.Element => {
  const lang = useI18n().beambox.right_panel.object_panel.option_panel;
  const isMobile = useIsMobile();
  const { activeKey } = use(ObjectPanelContext);
  const thresholdVisible = useMemo(() => activeKey === 'threshold', [activeKey]);
  const { checkIsLatestCall, getNextCallID } = useAsyncTask();
  const descriptionId = useId();
  const gesture = useRef<SliderGesture | undefined>(undefined);

  // antd Slider does not forward aria props to its handle, so set them on the rendered handle
  const describeSliderHandle = useCallback(
    (container: HTMLDivElement | null) => {
      const handle = container?.querySelector('[role="slider"]');

      handle?.setAttribute('aria-label', lang.threshold);
      handle?.setAttribute('aria-describedby', descriptionId);
    },
    [descriptionId, lang.threshold],
  );

  const handleThresholdChange = useCallback(
    async (value: null | number, drag?: SliderGesture) => {
      if (value === null || !Number.isFinite(value)) return;

      const val = Math.round(value);

      const callID = getNextCallID();
      const pngBase64 = await generateImageData(false, val);

      if (checkIsLatestCall(callID)) {
        changeAttribute(
          {
            'data-threshold': val,
            'xlink:href': pngBase64,
          },
          drag,
        );
      }
    },
    [changeAttribute, checkIsLatestCall, generateImageData, getNextCallID],
  );

  // Keep the preview live. The last async render may finish after pointer release.
  const sliderProps = {
    onChange: (value: number) => {
      gesture.current ??= {};
      void handleThresholdChange(value, gesture.current);
    },
    onChangeComplete: () => {
      gesture.current = undefined;
    },
  };

  return isMobile ? (
    <Popover
      content={
        <div className={styles.field}>
          <span className={styles.label}>{lang.threshold_short}</span>
          <ConfigProvider theme={{ token: { borderRadius: 100 } }}>
            <InputNumber
              aria-label={lang.threshold}
              className={styles.input}
              controls={false}
              onChange={handleThresholdChange}
              type="number"
              value={threshold}
              {...config}
            />
          </ConfigProvider>
          <Slider className={styles.slider} marks={{ 128: '128' }} {...sliderProps} value={threshold} {...config} />
          <p className={styles['help-text-inline']}>{lang.threshold_desc}</p>
        </div>
      }
      visible={thresholdVisible}
    >
      <ObjectPanelItem.Item
        autoClose={false}
        content={<OptionPanelIcons.Threshold />}
        id="threshold"
        label={lang.threshold_short}
      />
    </Popover>
  ) : (
    <>
      <div className={classNames(styles['option-block'], styles['with-slider'])}>
        <div className={styles.label}>
          {lang.threshold}
          <SettingHelp description={lang.threshold_desc} descriptionId={descriptionId} label={lang.threshold} />
        </div>
        <OptionsInput
          aria-describedby={descriptionId}
          aria-label={lang.threshold}
          className={styles.input}
          onChange={handleThresholdChange}
          outOfRange="clamp"
          value={threshold}
          {...config}
        />
      </div>
      <div ref={describeSliderHandle}>
        <ConfigProvider theme={sliderTheme}>
          <Slider {...sliderProps} value={threshold} {...config} />
        </ConfigProvider>
      </div>
    </>
  );
};

export default memo(ThresholdBlock);
