import React, { memo, use, useMemo, useState } from 'react';

import { Button, Popover } from 'antd-mobile';
import classNames from 'classnames';

import configOptions from '@core/app/constants/config-options';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { CUSTOM_PRESET_CONSTANT, writeData } from '@core/helpers/layer/layer-config-helper';
import useI18n from '@core/helpers/useI18n';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';
import objectPanelItemStyles from '../ObjectPanelItem.module.scss';

import styles from './Block.module.scss';
import ConfigSlider from './ConfigSlider';
import ConfigValueDisplay from './ConfigValueDisplay';
import GuideLabel from './guide/GuideLabel';
import initState from './initState';
import { ParameterRow } from './ParameterHelp';
import useRangeNotice from './useRangeNotice';

interface Props {
  type?: 'default' | 'modal' | 'panel-item';
}

const MultipassBlock = ({ type = 'default' }: Props): React.JSX.Element => {
  const MIN_VALUE = 1;
  const MAX_VALUE = 10;
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;

  const { activeKey } = use(ObjectPanelContext);

  const { change, multipass } = useConfigPanelStore();
  const simpleMode = !useGlobalPreferenceStore((state) => state['print-advanced-mode']);
  const { hasMultiValue, value } = multipass;
  const timeEstimationButtonEventEmitter = useMemo(
    () => eventEmitterFactory.createEventEmitter('time-estimation-button'),
    [],
  );

  const handleChange = (val: number) => {
    change({ configName: CUSTOM_PRESET_CONSTANT, multipass: val });
    timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null);

    if (type !== 'modal') {
      const batchCmd = new history.BatchCommand('Change multipass');

      layerManager.getSelectedLayers().forEach((layerName) => {
        writeData(layerName, 'multipass', val, { batchCmd });
        writeData(layerName, 'configName', CUSTOM_PRESET_CONSTANT, { batchCmd });
      });
      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    }
  };

  const sliderOptions = useMemo(() => (simpleMode ? configOptions.multipassOptions : undefined), [simpleMode]);
  const [preview, setPreview] = useState<null | number>(null);
  const rangeNotice = useRangeNotice({
    field: t.print_multipass,
    hasMultiValue,
    max: MAX_VALUE,
    min: MIN_VALUE,
    unit: t.times,
    value,
  });

  const content = (
    <div className={classNames(styles.panel, styles[type], { [styles['with-field']]: type !== 'panel-item' })}>
      <ParameterRow type={type}>
        <span className={styles.title}>
          <GuideLabel title={t.print_multipass} topic="multipass" />
        </span>
        <ConfigValueDisplay
          ariaDescribedBy={rangeNotice.describedBy}
          ariaLabel={t.print_multipass}
          hasMultiValue={preview === null && hasMultiValue}
          inputId="multipass-input"
          max={MAX_VALUE}
          min={MIN_VALUE}
          onChange={handleChange}
          options={sliderOptions}
          type={type}
          unit={t.times}
          value={preview ?? value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      <ConfigSlider
        hasMultiValue={hasMultiValue}
        id="multipass"
        max={MAX_VALUE}
        min={MIN_VALUE}
        onChange={handleChange}
        onPreview={setPreview}
        options={sliderOptions}
        step={1}
        type={type}
        value={value}
      />
      {rangeNotice.notice}
    </div>
  );

  return type === 'panel-item' ? (
    <Popover content={content} visible={activeKey === 'multipass'}>
      <ObjectPanelItem.Item
        autoClose={false}
        content={
          <Button
            className={classNames(objectPanelItemStyles['number-item'], styles['display-btn'])}
            fill="outline"
            shape="rounded"
            size="mini"
          >
            {hasMultiValue ? '-' : value}
          </Button>
        }
        id="multipass"
        label={t.print_multipass}
      />
    </Popover>
  ) : (
    content
  );
};

export default memo(MultipassBlock);
