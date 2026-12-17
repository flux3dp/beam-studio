import React, { memo, use, useCallback, useEffect, useId, useMemo, useState } from 'react';

import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button, Popover } from 'antd-mobile';
import classNames from 'classnames';

import { getWorkarea } from '@core/app/constants/workarea-constants';
import ConfigPanelIcons from '@core/app/icons/config-panel/ConfigPanelIcons';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import checkPwmImages from '@core/helpers/layer/check-pwm-images';
import {
  CUSTOM_PRESET_CONSTANT,
  getData,
  getMultiSelectData,
  writeDataLayer,
} from '@core/helpers/layer/layer-config-helper';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import { uvFrequencyToPower, uvPowerToFrequency } from '@core/helpers/layer/uvPowerFrequency';
import useI18n from '@core/helpers/useI18n';
import type { ConfigItem } from '@core/interfaces/ILayerConfig';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelController from '../contexts/ObjectPanelController';
import ObjectPanelItem from '../ObjectPanelItem';
import objectPanelItemStyles from '../ObjectPanelItem.module.scss';

import AdvancedPowerPanel from './AdvancedPowerPanel';
import styles from './Block.module.scss';
import ConfigSlider from './ConfigSlider';
import ConfigValueDisplay from './ConfigValueDisplay';
import { useHighPowerWarning } from './highPowerWarning';
import initState from './initState';
import ParameterHelp, { ParameterDescription, ParameterLabel, ParameterRow } from './ParameterHelp';
import { clearMinPower } from './sideEffects';
import usePromarkLimit, { useIsPromarkUV } from './usePromarkLimit';
import useRangeNotice from './useRangeNotice';

const MAX_VALUE = 100;
const MIN_VALUE = 0;

function PowerBlock({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element {
  const lang = useI18n();
  const workarea = useWorkarea();
  const t = lang.beambox.right_panel.laser_panel;
  const { change, diode, frequency, module, power: layerPower, update } = useConfigPanelStore();
  const isPromarkUV = useIsPromarkUV();
  const { power: promarkPowerLimit } = usePromarkLimit();
  const { max, min } = (isPromarkUV && promarkPowerLimit) || {
    max: MAX_VALUE,
    min: workarea === 'fbg1' ? 1 : MIN_VALUE,
  };
  // UV power stands for its frequency, which is what the machine uses: show the power the frequency
  // gives, so a layer whose two values disagree (or a frequency set below 40kHz) reads correctly
  const power = useMemo<ConfigItem<number>>(
    () =>
      isPromarkUV
        ? { hasMultiValue: frequency.hasMultiValue, value: Math.round(uvFrequencyToPower(frequency.value) * 10) / 10 }
        : layerPower,
    [isPromarkUV, frequency, layerPower],
  );
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const { activeKey } = use(ObjectPanelContext);
  const [showModal, setShowModal] = useState(false);
  const openModal = useCallback(() => setShowModal(true), []);
  const closeModal = useCallback(() => setShowModal(false), []);
  const visible = activeKey === 'power';
  const [hasPwmImages, setHasPwmImages] = useState(() => checkPwmImages(selectedLayers));

  useEffect(() => {
    const handler = () => setHasPwmImages(checkPwmImages(selectedLayers));

    ObjectPanelController.events.on('pwm-changed', handler);

    return () => {
      ObjectPanelController.events.off('pwm-changed', handler);
    };
  });
  useEffect(() => {
    setHasPwmImages(checkPwmImages(selectedLayers));
  }, [selectedLayers]);

  const handleChange = (value: number) => {
    // kept with its decimals: the backend rounds the frequency itself. At 100% a frequency already
    // in the 30–40kHz band is kept (uvPowerToFrequency): the panel's here, each layer's own below
    const uvFrequency = isPromarkUV ? uvPowerToFrequency(value, frequency.value) : undefined;

    change({
      configName: CUSTOM_PRESET_CONSTANT,
      power: value,
      ...(uvFrequency !== undefined && { frequency: uvFrequency }),
    });

    if (type !== 'modal') {
      const batchCmd = new history.BatchCommand('Change power');
      const layers = selectedLayers.map((layerName) => getLayerByName(layerName)!);
      let minPowerChanged = false;

      layers.forEach((layer) => {
        writeDataLayer(layer, 'power', value, { batchCmd });
        writeDataLayer(layer, 'configName', CUSTOM_PRESET_CONSTANT, { batchCmd });

        if (uvFrequency !== undefined) {
          writeDataLayer(layer, 'frequency', uvPowerToFrequency(value, getData(layer, 'frequency') as number), {
            batchCmd,
          });
        }

        minPowerChanged = clearMinPower(layer, value, batchCmd) || minPowerChanged;
      });

      if (minPowerChanged) {
        const currentLayerName = layerManager.getCurrentLayerName();
        const selectedIdx = selectedLayers.findIndex((layerName) => layerName === currentLayerName);
        const config = getMultiSelectData(layers, selectedIdx, 'minPower') as ConfigItem<number>;

        update({ minPower: config });
      }

      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    }
  };

  const workareaObj = useMemo(() => getWorkarea(workarea), [workarea]);
  const highPowerWarning = useHighPowerWarning(type, {
    diode: diode?.value,
    module: module?.value,
    power: power.value,
  });
  const minPower = workareaObj.minPower ?? -1;
  const showLowPowerWarning =
    type !== 'modal' && power.hasMultiValue && !isPromarkUV
      ? selectedLayers.some((name) => {
          const layer = layerManager.getLayerElementByName(name);

          if (!layer || layer.getAttribute('display') === 'none') return false;

          const strength = getData(layer, 'power');

          return strength !== undefined && strength < minPower;
        })
      : power.value < minPower;
  const highWarning = highPowerWarning === 'module' ? t.high_power_module_warning : t.high_power_warning;
  const warningText =
    [highPowerWarning && highWarning, showLowPowerWarning && t.low_power_warning].filter(Boolean).join(' ') || null;
  const warningId = useId();
  const [preview, setPreview] = useState<null | number>(null);
  // Keep the saved precision visible, particularly around the 70% warning threshold.
  const decimal = String(power.value).split('.')[1]?.length ?? 1;

  // a mistyped power is refused, not clamped: 250 must not become 100%
  const rangeNotice = useRangeNotice({
    decimal,
    field: t.strength,
    hasMultiValue: power.hasMultiValue,
    max,
    min,
    mode: 'reject',
    unit: '%',
    value: power.value,
  });
  const helpText = isPromarkUV ? t.frequency_hint_uv : t.power_desc;
  // on mobile the help text sits in the open editor instead of behind a button
  const helpTextId = useId();
  const describedBy =
    [type === 'panel-item' ? helpTextId : undefined, warningText ? warningId : undefined, rangeNotice.describedBy]
      .filter(Boolean)
      .join(' ') || undefined;

  const content = (
    <div className={classNames(styles.panel, styles[type], { [styles['with-field']]: type !== 'panel-item' })}>
      <ParameterRow type={type}>
        <span className={styles.title}>
          <ParameterLabel title={t.strength}>
            {type !== 'panel-item' && <ParameterHelp description={helpText} title={t.strength} />}
            {type !== 'panel-item' && hasPwmImages && (
              <button
                aria-label={t.pwm_advanced_setting}
                className={styles.icon}
                onClick={openModal}
                title={t.pwm_advanced_setting}
                type="button"
              >
                <ConfigPanelIcons.ColorAdjustment aria-hidden />
              </button>
            )}
          </ParameterLabel>
        </span>
        {type === 'panel-item' && <ParameterDescription id={helpTextId}>{helpText}</ParameterDescription>}
        <ConfigValueDisplay
          ariaDescribedBy={describedBy}
          ariaLabel={t.strength}
          decimal={decimal}
          hasMultiValue={preview === null && power.hasMultiValue}
          inputId="power-input"
          max={max}
          min={min}
          onChange={handleChange}
          type={type}
          unit="%"
          value={preview ?? power.value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      <ConfigSlider
        ariaDescribedBy={warningText ? warningId : undefined}
        hasMultiValue={power.hasMultiValue}
        id="power_value"
        isGradient
        max={max}
        // the slider counts whole steps from its min, so UV (from ~15.6%) starts at 16; decimals
        // down to the real minimum are typed into the input
        min={Math.ceil(min)}
        onChange={handleChange}
        onPreview={setPreview}
        type={type}
        value={power.value}
      />
      <div aria-live="polite">
        {warningText && (
          <div className={styles.warning} id={warningId}>
            <div aria-hidden className={styles['warning-icon']}>
              <ExclamationCircleOutlined />
            </div>
            <div className={styles['warning-text']}>{warningText}</div>
          </div>
        )}
      </div>
      {rangeNotice.notice}
    </div>
  );

  return (
    <>
      {type === 'panel-item' ? (
        <Popover content={content} visible={visible}>
          <ObjectPanelItem.Item
            autoClose={false}
            content={
              <Button className={objectPanelItemStyles['number-item']} fill="outline" shape="rounded" size="mini">
                {power.hasMultiValue ? '-' : power.value}
              </Button>
            }
            id="power"
            label={t.strength}
          />
        </Popover>
      ) : (
        content
      )}
      {showModal && hasPwmImages && <AdvancedPowerPanel onClose={closeModal} />}
    </>
  );
}

export default memo(PowerBlock);
