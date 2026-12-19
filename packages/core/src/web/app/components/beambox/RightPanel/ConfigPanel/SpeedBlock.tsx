import React, { memo, use, useId, useMemo, useRef, useState } from 'react';

import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button as AntdButton } from 'antd';
import { Button, Popover } from 'antd-mobile';
import classNames from 'classnames';
import { pick } from 'remeda';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/react/shallow';

import { promarkModels } from '@core/app/actions/beambox/constant';
import { showVectorSpeedConstraintSetting } from '@core/app/components/settings/modal/SettingsModal';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { getSpeedOptions } from '@core/app/constants/config-options';
import { getWarningSpeed as getCurveEngravingWarningSpeed } from '@core/app/constants/curveEngraving';
import { laserModules, LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { getAutoFeeder } from '@core/helpers/addOn';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import doLayersContainsVector from '@core/helpers/layer/check-vector';
import { CUSTOM_PRESET_CONSTANT, getData, writeData } from '@core/helpers/layer/layer-config-helper';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';
import objectPanelItemStyles from '../ObjectPanelItem.module.scss';

import styles from './Block.module.scss';
import ConfigSlider from './ConfigSlider';
import ConfigValueDisplay from './ConfigValueDisplay';
import initState from './initState';
import ParameterHelp, { ParameterDescription, ParameterLabel, ParameterRow } from './ParameterHelp';
import useRangeNotice from './useRangeNotice';

const moduleSpeedLimit = 500; // for bm2

const SpeedBlock = ({ type = 'default' }: { type?: 'default' | 'modal' | 'panel-item' }): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.beambox.right_panel.laser_panel;
  const { change, module, speed } = useConfigPanelStore();
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const hasVector = useLayerStore((state) => state.hasVector);
  const simpleMode = !useGlobalPreferenceStore((state) => state['print-advanced-mode']);
  const { activeKey, updateActiveKey } = use(ObjectPanelContext);
  const visible = activeKey === 'speed';
  const { hasData: hasCurveEngraving, maxAngle } = useCurveEngravingStore();
  const timeEstimationButtonEventEmitter = useMemo(
    () => eventEmitterFactory.createEventEmitter('time-estimation-button'),
    [],
  );

  const { hasMultiValue, value } = speed;
  const layerModule = module.value;
  const { isLaser, isNormalLaser, isPrinting } = useMemo(
    () => ({
      isLaser: laserModules.has(layerModule),
      isNormalLaser: layerModule === LayerModule.LASER_UNIVERSAL,
      isPrinting: printingModules.has(layerModule),
    }),
    [layerModule],
  );

  const isInch = useStorageStore((state) => state.isInch);
  const {
    calculateUnit: fakeUnit,
    decimal,
    display: displayUnit,
  } = useMemo(() => {
    return isInch
      ? ({ calculateUnit: 'inch', decimal: 2, display: 'in/s' } as const)
      : ({ calculateUnit: 'mm', decimal: 1, display: 'mm/s' } as const);
  }, [isInch]);
  const workarea = useWorkarea();
  const isPromark = useMemo(() => promarkModels.has(workarea), [workarea]);
  const addOnInfo = useMemo(() => getAddOnInfo(workarea), [workarea]);
  const { 'auto-feeder': autoFeeder, borderless } = useDocumentStore(
    useShallow((state) => pick(state, ['auto-feeder', 'borderless'])),
  );
  const isAutoFeederOn = useMemo(
    () => getAutoFeeder({ addOnInfo, values: { autoFeeder, borderless } }),
    [addOnInfo, autoFeeder, borderless],
  );
  const {
    curveSpeedLimit,
    maxSpeed: workareaMaxSpeed,
    minSpeed: minValue,
    minSpeedWarning,
    vectorSpeedLimit,
  } = useMemo(() => {
    const workareaObj = getWorkarea(workarea);

    return {
      curveSpeedLimit: workareaObj.curveSpeedLimit?.x,
      maxSpeed: workareaObj.maxSpeed,
      minSpeed: workareaObj.minSpeed,
      minSpeedWarning: workareaObj.minSpeedWarning,
      vectorSpeedLimit: (isAutoFeederOn && addOnInfo.autoFeeder?.vectorSpeedLimit) || workareaObj.vectorSpeedLimit,
    };
  }, [workarea, addOnInfo, isAutoFeederOn]);

  const maxValue = useMemo(() => {
    let value = workareaMaxSpeed;

    if (curveSpeedLimit !== undefined && hasCurveEngraving) value = Math.min(value, curveSpeedLimit);

    if (layerModule === LayerModule.PRINTER_4C) value = Math.min(value, 45);
    else if (layerModule === LayerModule.LASER_1064 && workarea === 'fbm2') value = Math.min(value, 150);

    return value;
  }, [workareaMaxSpeed, layerModule, workarea, hasCurveEngraving, curveSpeedLimit]);

  const vectorSpeedWarning = useMemo(() => {
    if (!vectorSpeedLimit || !isLaser) return '';

    return sprintf(isAutoFeederOn ? t.speed_constrain_warning_auto_feeder : t.speed_constrain_warning, {
      limit: `${units.convertUnit(vectorSpeedLimit, fakeUnit, 'mm', 2)} ${displayUnit}`,
    });
  }, [vectorSpeedLimit, isLaser, isAutoFeederOn, t, fakeUnit, displayUnit]);

  const moduleSpeedWarning = useMemo(() => {
    return sprintf(t.speed_constrain_warning_module_addon, {
      limit: `${units.convertUnit(moduleSpeedLimit, fakeUnit, 'mm', 2)} ${displayUnit}`,
    });
  }, [t.speed_constrain_warning_module_addon, fakeUnit, displayUnit]);
  const hasVectorLimit = useGlobalPreferenceStore((state) => state.vector_speed_constraint);
  const hasModuleAddon = useDocumentStore((state) => state['enable-1064'] || state['enable-4c']);

  // the cap applies to a layer's own speed and only when that layer has vector paths: a raster-only
  // layer above the cap selected with a slow vector layer is not capped
  const isVectorCapped = useMemo(() => {
    if (isPromark || !isLaser || !hasVector || !hasVectorLimit || !vectorSpeedLimit) return false;

    // the parameter dialog edits one layer, with the speed not yet written to it
    if (type === 'modal') {
      return value > vectorSpeedLimit && doLayersContainsVector(selectedLayers.map(layerManager.getLayerElementByName));
    }

    return selectedLayers.some((name) => {
      const layer = layerManager.getLayerElementByName(name);
      const layerSpeed = getData(layer, 'speed');

      return layerSpeed !== undefined && layerSpeed > vectorSpeedLimit && doLayersContainsVector([layer]);
    });
    // value and hasMultiValue: re-read the layers after a speed edit
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [isPromark, isLaser, hasVector, hasVectorLimit, vectorSpeedLimit, type, value, hasMultiValue, selectedLayers]);

  const isBelowSpeedWarning =
    minSpeedWarning &&
    (type !== 'modal' && hasMultiValue
      ? selectedLayers.some((name) => {
          const speed = getData(layerManager.getLayerElementByName(name), 'speed');

          return speed !== undefined && speed < minSpeedWarning;
        })
      : value < minSpeedWarning);
  let warningText = '';

  if (!isPromark && workarea !== 'fbg1' && isLaser) {
    if (isVectorCapped) {
      warningText = vectorSpeedWarning;
    } else if (isBelowSpeedWarning) {
      warningText = t.low_speed_warning;
    } else if (addOnInfo.multiModules && isNormalLaser && hasModuleAddon && value > moduleSpeedLimit) {
      warningText = moduleSpeedWarning;
    }
  }

  const handleChange = (val: number) => {
    if (workarea === 'fbg1') val = Math.max(minValue, Math.min(maxValue, Math.round(val)));

    change({ configName: CUSTOM_PRESET_CONSTANT, speed: val });
    timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null);

    if (type !== 'modal') {
      const batchCmd = new history.BatchCommand('Change speed');

      selectedLayers.forEach((layerName) => {
        writeData(layerName, 'speed', val, { applyPrinting: true, batchCmd });
        writeData(layerName, 'configName', CUSTOM_PRESET_CONSTANT, { batchCmd });
      });
      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    }
  };

  const sliderOptions = useMemo(
    () => (simpleMode && isPrinting ? getSpeedOptions(lang, layerModule) : undefined),
    [simpleMode, isPrinting, lang, layerModule],
  );
  const warningPercent = useMemo(() => {
    let warningSpeed: null | number = null;

    if (hasCurveEngraving) {
      warningSpeed = getCurveEngravingWarningSpeed(workarea, maxAngle);
    }

    if (!isPrinting && hasVector && vectorSpeedLimit) {
      warningSpeed = warningSpeed ? Math.min(warningSpeed, vectorSpeedLimit) : vectorSpeedLimit;
    }

    if (warningSpeed === null) return undefined;

    return ((warningSpeed - minValue) / (maxValue - minValue)) * 100;
  }, [isPrinting, hasVector, vectorSpeedLimit, minValue, maxValue, hasCurveEngraving, workarea, maxAngle]);

  const [preview, setPreview] = useState<null | number>(null);
  // The slider steps by tenths. A typed value or preset may be more
  // precise, especially at the low end of the speed range.
  const displayPrecision = !isInch && Math.round(value * 10) / 10 !== value ? 4 : decimal;
  const warningId = useId();
  const openPreferencesRef = useRef<HTMLButtonElement>(null);
  const isVectorWarning = warningText !== '' && warningText === vectorSpeedWarning;

  const openPreferences = () => {
    // the Speed popover would stay above Preferences
    if (type === 'panel-item') updateActiveKey(null);

    showVectorSpeedConstraintSetting(() => {
      if (openPreferencesRef.current?.isConnected) {
        openPreferencesRef.current.focus();

        return;
      }

      const speedTrigger =
        type === 'panel-item'
          ? document.querySelector<HTMLElement>('#speed button')
          : document.getElementById('speed-input');

      speedTrigger?.focus();
    });
  };

  // a mistyped speed is refused, not clamped; advisories such as the vector limit are not bounds
  const rangeNotice = useRangeNotice({
    decimal,
    field: t.speed,
    hasMultiValue,
    isInch,
    max: maxValue,
    min: minValue,
    mode: 'reject',
    unit: displayUnit,
    value,
  });

  const describedBy =
    [warningText ? warningId : undefined, rangeNotice.describedBy].filter(Boolean).join(' ') || undefined;

  const content = (
    <div className={classNames(styles.panel, styles[type], { [styles['with-field']]: type !== 'panel-item' })}>
      <ParameterRow type={type}>
        <span className={styles.title}>
          <ParameterLabel title={t.speed}>
            {/* Promark keeps its own note as the only help; printing and UV layers move a print head */}
            {type !== 'panel-item' && (
              <ParameterHelp
                description={isPromark ? t.promark_speed_desc : isLaser ? t.speed_desc : t.print_speed_desc}
                title={t.speed}
              />
            )}
          </ParameterLabel>
        </span>
        {type === 'panel-item' && (
          <ParameterDescription id="speed-help-text">
            {isPromark ? t.promark_speed_desc : isLaser ? t.speed_desc : t.print_speed_desc}
          </ParameterDescription>
        )}
        <ConfigValueDisplay
          ariaDescribedBy={describedBy}
          ariaLabel={t.speed}
          decimal={workarea === 'fbg1' && !isInch ? 0 : displayPrecision}
          hasMultiValue={preview === null && hasMultiValue}
          inputId="speed-input"
          max={maxValue}
          min={minValue}
          onChange={handleChange}
          options={sliderOptions}
          type={type}
          unit={displayUnit}
          value={Math.min(Math.max(preview ?? value, minValue), maxValue)}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      <ConfigSlider
        ariaDescribedBy={warningText ? warningId : undefined}
        decimal={workarea === 'fbg1' && !isInch ? 0 : decimal}
        hasMultiValue={hasMultiValue}
        id="speed"
        isGradient
        max={maxValue}
        min={minValue}
        onChange={handleChange}
        onPreview={setPreview}
        options={sliderOptions}
        step={workarea === 'fbg1' ? 1 : 0.1}
        type={type}
        unit={displayUnit}
        value={value}
        warningPercent={warningPercent}
      />
      {rangeNotice.notice}
      {warningText ? (
        <div className={styles.warning}>
          <div aria-hidden className={styles['warning-icon']}>
            <ExclamationCircleOutlined />
          </div>
          <div>
            <div className={styles['warning-text']} id={warningId}>
              {warningText}
            </div>
            {isVectorWarning && (
              <AntdButton
                className={styles['open-preferences']}
                onClick={openPreferences}
                ref={openPreferencesRef}
                size="small"
                type="link"
              >
                {lang.print_and_cut.open_preferences}
              </AntdButton>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );

  const displayValue = useMemo(() => {
    if (hasMultiValue) return '-';

    const selectedOption = sliderOptions?.find((opt) => opt.value === value);

    if (selectedOption) {
      return selectedOption.label;
    }

    return units.convertUnit(value, fakeUnit, 'mm', displayPrecision);
  }, [displayPrecision, hasMultiValue, sliderOptions, value, fakeUnit]);

  return type === 'panel-item' ? (
    <Popover content={content} visible={visible}>
      <ObjectPanelItem.Item
        autoClose={false}
        content={
          <Button
            className={classNames(objectPanelItemStyles['number-item'], styles['display-btn'])}
            fill="outline"
            shape="rounded"
            size="mini"
          >
            <span style={{ whiteSpace: 'nowrap' }}>{displayValue}</span>
          </Button>
        }
        id="speed"
        label={t.speed}
      />
    </Popover>
  ) : (
    content
  );
};

export default memo(SpeedBlock);
