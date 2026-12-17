import React, { memo, use, useCallback, useMemo, useState } from 'react';

import { Button, Popover } from 'antd-mobile';
import classNames from 'classnames';
import { match } from 'ts-pattern';

import { PrintingColors } from '@core/app/constants/color-constants';
import { getSaturationOptions, getWhiteSaturationOptions } from '@core/app/constants/config-options';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import ConfigPanelIcons from '@core/app/icons/config-panel/ConfigPanelIcons';
import ObjectPanelIcons from '@core/app/icons/object-panel/ObjectPanelIcons';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { CUSTOM_PRESET_CONSTANT, writeData } from '@core/helpers/layer/layer-config-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useI18n from '@core/helpers/useI18n';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';
import objectPanelItemStyles from '../ObjectPanelItem.module.scss';

import ColorRationModal from './ColorRatioModal';
import ConfigSlider from './ConfigSlider';
import ConfigValueDisplay from './ConfigValueDisplay';
import GuideLabel from './guide/GuideLabel';
import initState from './initState';
import styles from './InkBlock.module.scss';
import { ParameterRow } from './ParameterHelp';
import useRangeNotice from './useRangeNotice';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const MIN_VALUE = 1;

function InkBlock({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const { change, color, fullcolor, ink, module: layerModule } = useConfigPanelStore();
  const simpleMode = !useGlobalPreferenceStore((state) => state['print-advanced-mode']);
  const { activeKey } = use(ObjectPanelContext);
  const [showModal, setShowModal] = useState(false);
  const visible = activeKey === 'power';
  const handleChange = (value: number) => {
    change({ configName: CUSTOM_PRESET_CONSTANT, ink: value });

    if (type !== 'modal') {
      const batchCmd = new history.BatchCommand('Change ink');

      layerManager.getSelectedLayers().forEach((layerName) => {
        writeData(layerName, 'ink', value, { batchCmd });
        writeData(layerName, 'configName', CUSTOM_PRESET_CONSTANT, { batchCmd });
      });
      batchCmd.onAfter = initState;
      svgCanvas.addCommandToHistory(batchCmd);
    }
  };
  const sliderOptions = useMemo(() => {
    if (!simpleMode) return undefined;

    if (color.value === PrintingColors.WHITE) {
      return getWhiteSaturationOptions(lang, layerModule.value);
    }

    return getSaturationOptions(lang, layerModule.value);
  }, [simpleMode, color.value, lang, layerModule.value]);
  const [maxValue, unit] = useMemo(() => {
    return match<LayerModuleType, [number, string | undefined]>(layerModule.value)
      .with(LayerModule.PRINTER_4C, LayerModule.UV_VARNISH, LayerModule.UV_WHITE_INK, () => [100, '%'])
      .otherwise(() => [15, undefined]);
  }, [layerModule.value]);
  const openModal = useCallback(() => setShowModal(true), []);
  const closeModal = useCallback(() => setShowModal(false), []);
  const [preview, setPreview] = useState<null | number>(null);
  const rangeNotice = useRangeNotice({
    field: t.ink_saturation,
    hasMultiValue: ink.hasMultiValue,
    max: maxValue,
    min: MIN_VALUE,
    unit,
    value: ink.value,
  });

  const content = (
    <div className={classNames(styles.panel, styles[type], { [styles['with-field']]: type !== 'panel-item' })}>
      <ParameterRow type={type}>
        <span className={styles.title}>
          <GuideLabel title={t.ink_saturation} topic="ink">
            {!fullcolor.hasMultiValue && type !== 'panel-item' && (
              <button
                aria-label={t.color_adjustment}
                className={styles.icon}
                onClick={openModal}
                title={t.color_adjustment}
                type="button"
              >
                <ConfigPanelIcons.ColorAdjustment aria-hidden />
              </button>
            )}
          </GuideLabel>
        </span>
        <ConfigValueDisplay
          ariaDescribedBy={rangeNotice.describedBy}
          ariaLabel={t.ink_saturation}
          hasMultiValue={preview === null && ink.hasMultiValue}
          inputId="saturation-input"
          max={maxValue}
          min={MIN_VALUE}
          onChange={handleChange}
          options={sliderOptions}
          type={type}
          unit={unit}
          value={preview ?? ink.value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      <ConfigSlider
        hasMultiValue={ink.hasMultiValue}
        id="saturation"
        max={maxValue}
        min={MIN_VALUE}
        onChange={handleChange}
        onPreview={setPreview}
        options={sliderOptions}
        step={1}
        type={type}
        value={ink.value}
      />
      {rangeNotice.notice}
    </div>
  );

  const displayValue = useMemo(() => {
    if (ink.hasMultiValue) return '-';

    const selectedOption = sliderOptions?.find((opt) => opt.value === ink.value);

    if (selectedOption) {
      return selectedOption.label;
    }

    return ink.value;
  }, [ink.hasMultiValue, ink.value, sliderOptions]);

  return (
    <>
      {type === 'panel-item' ? (
        <>
          {fullcolor.value && <ObjectPanelItem.Divider />}
          <Popover content={content} visible={visible}>
            <ObjectPanelItem.Item
              autoClose={false}
              content={
                <Button className={objectPanelItemStyles['number-item']} fill="outline" shape="rounded" size="mini">
                  <span style={{ whiteSpace: 'nowrap' }}>{displayValue}</span>
                </Button>
              }
              id="power"
              label={t.ink_saturation}
            />
          </Popover>
          <ObjectPanelItem.Item
            content={<ObjectPanelIcons.Parameter />}
            disabled={!fullcolor.value}
            id="color-adjustment"
            label={t.color_adjustment_short}
            onClick={openModal}
          />
          {fullcolor.value && <ObjectPanelItem.Divider />}
        </>
      ) : (
        content
      )}
      {showModal && <ColorRationModal fullColor={fullcolor.value} onClose={closeModal} />}
    </>
  );
}

export default memo(InkBlock);
