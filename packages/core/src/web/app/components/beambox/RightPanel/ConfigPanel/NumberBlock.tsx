import React, { memo, use, useCallback, useEffect, useId, useMemo, useState } from 'react';

import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button, Popover } from 'antd-mobile';
import classNames from 'classnames';

import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useStorageStore } from '@core/app/stores/storageStore';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import {
  CUSTOM_PRESET_CONSTANT,
  presetRelatedConfigs,
  timeRelatedConfigs,
  writeDataLayer,
} from '@core/helpers/layer/layer-config-helper';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import units from '@core/helpers/units';
import useI18n from '@core/helpers/useI18n';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';

import { ObjectPanelContext } from '../contexts/ObjectPanelContext';
import ObjectPanelItem from '../ObjectPanelItem';
import objectPanelItemStyles from '../ObjectPanelItem.module.scss';

import styles from './Block.module.scss';
import ConfigSlider from './ConfigSlider';
import ConfigValueDisplay from './ConfigValueDisplay';
import { GuideDiagram } from './guide/Artwork';
import { getGuideText } from './guide/getGuideText';
import GuideLabel from './guide/GuideLabel';
import type { GuideTopic } from './guide/topics';
import initState from './initState';
import ParameterHelp, { ParameterDescription, ParameterLabel, ParameterRow } from './ParameterHelp';
import useRangeNotice from './useRangeNotice';

interface Props {
  configKey: ConfigKey;
  /** not detect inch or mm, always use props unit */
  forceUsePropsUnit?: boolean;
  guide?: GuideTopic;
  hasSlider?: boolean;
  id?: string;
  lightTitle?: boolean;
  max?: number;
  min?: number;
  /**  Number input or button for panel-item */
  panelType?: 'button' | 'input';
  precision?: number;
  precisionInch?: number;
  sliderStep?: number;
  step?: number;
  title: string;
  tooltip?: string;
  type?: 'default' | 'modal' | 'panel-item';
  unit?: string;
  /** a note under the control, also read as the input's description */
  warning?: string;
}

const NumberBlock = ({
  configKey: key,
  forceUsePropsUnit,
  guide,
  hasSlider,
  id,
  lightTitle,
  max = 100,
  min = 0,
  panelType = 'input',
  precision = 0,
  precisionInch = precision + 2,
  sliderStep,
  step = 1,
  title,
  tooltip: plainTooltip,
  type = 'default',
  unit,
  warning,
}: Props): React.ReactNode => {
  const lang = useI18n();
  const tooltip = guide ? [getGuideText(lang)[guide], plainTooltip].filter(Boolean).join('\n') : plainTooltip;
  const isPanelType = useMemo(() => type === 'panel-item', [type]);
  const warningId = useId();
  const helpTextId = useId();
  const { activeKey } = use(ObjectPanelContext);
  const {
    change,
    [key]: { hasMultiValue, value = 0 },
  } = useConfigPanelStore();
  const { isPresetRelated, isTimeRelated } = useMemo(
    () => ({
      isPresetRelated: presetRelatedConfigs.has(key),
      isTimeRelated: timeRelatedConfigs.has(key),
    }),
    [key],
  );
  const isDefaultInch = useStorageStore((state) => state.isInch);
  const { isInch, unit: displayUnit } = useMemo(() => {
    if (forceUsePropsUnit || !unit?.includes('mm') || !isDefaultInch) {
      return { isInch: false, unit };
    }

    return { isInch: true, unit: unit.replace('mm', 'in') };
  }, [unit, forceUsePropsUnit, isDefaultInch]);
  const displayPrecision = useMemo(
    () => (isInch ? (precisionInch ?? precision) : precision),
    [isInch, precision, precisionInch],
  );
  const [preview, setPreview] = useState<null | number>(null);
  const rangeNotice = useRangeNotice({
    decimal: displayPrecision,
    field: title,
    hasMultiValue,
    isInch,
    max,
    min,
    unit: displayUnit,
    value: typeof value === 'number' ? value : 0,
  });

  const handleChange = useCallback(
    (input: number) => {
      const newVal = key === 'repeat' ? Math.round(input) : input;

      if ((newVal === value && !hasMultiValue) || typeof value !== 'number') return;

      const noHistory = value > max || value < min;
      const payload: Record<string, number | string> = { [key]: newVal };
      const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');

      if (isPresetRelated) payload.configName = CUSTOM_PRESET_CONSTANT;

      change(payload);

      if (isTimeRelated) timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null);

      if (type !== 'modal') {
        const batchCmd = noHistory ? undefined : new history.BatchCommand(`Change ${key}`);

        layerManager.getSelectedLayers().forEach((layerName) => {
          const layer = getLayerByName(layerName)!;

          writeDataLayer(layer, key, newVal, { batchCmd });

          if (isPresetRelated) {
            writeDataLayer(layer, 'configName', CUSTOM_PRESET_CONSTANT, { batchCmd });
          }
        });

        if (batchCmd) {
          batchCmd.onAfter = initState;
          undoManager.addCommandToHistory(batchCmd);
        }
      }
    },
    [change, value, key, max, min, isPresetRelated, isTimeRelated, type, hasMultiValue],
  );

  useEffect(() => {
    if (typeof value !== 'number') return;

    if (value > max) handleChange(max);

    if (value < min) handleChange(min);
  }, [value, max, min, handleChange]);

  if (typeof value !== 'number') {
    console.warn(`NumberBlock: Config ${key}: ${value} type is not number`);

    return null;
  }

  if (isPanelType && panelType === 'button') {
    return (
      <ObjectPanelItem.Number
        decimal={displayPrecision}
        hasMultiValue={hasMultiValue}
        hint={tooltip}
        id={id ?? key}
        label={title}
        max={max}
        min={min}
        note={warning}
        unit={unit}
        updateValue={handleChange}
        value={value}
      />
    );
  }

  const content = (
    <div
      className={classNames(styles.panel, {
        [styles['with-field']]: !isPanelType,
        [styles['without-drag']]: !hasSlider,
      })}
    >
      <ParameterRow type={type}>
        <span className={classNames(styles.title, { [styles.light]: lightTitle })}>
          {guide && !isPanelType ? (
            <GuideLabel description={tooltip} title={title} topic={guide} />
          ) : (
            <ParameterLabel title={title}>
              {tooltip && !isPanelType && <ParameterHelp description={tooltip} title={title} />}
            </ParameterLabel>
          )}
        </span>
        {/* on mobile the help text sits in the open editor instead of behind a button */}
        {guide && isPanelType && <GuideDiagram topic={guide} />}
        {tooltip && isPanelType && <ParameterDescription id={helpTextId}>{tooltip}</ParameterDescription>}
        <ConfigValueDisplay
          ariaDescribedBy={
            [tooltip && isPanelType ? helpTextId : undefined, rangeNotice.describedBy, warning ? warningId : undefined]
              .filter(Boolean)
              .join(' ') || undefined
          }
          ariaLabel={title}
          decimal={displayPrecision}
          hasMultiValue={preview === null && hasMultiValue}
          inputId={id}
          isInch={isInch}
          max={max}
          min={min}
          onChange={handleChange}
          step={step * (isInch ? 1.27 : 1)}
          type={type}
          unit={displayUnit}
          value={preview ?? value}
          {...rangeNotice.inputProps}
        />
      </ParameterRow>
      {hasSlider && (
        <ConfigSlider
          hasMultiValue={hasMultiValue}
          id={id ? `${id}-slider` : undefined}
          max={max}
          min={min}
          onChange={handleChange}
          onPreview={setPreview}
          step={(sliderStep ?? step) * (isInch ? 1.27 : 1)}
          type={type}
          value={value}
        />
      )}
      {rangeNotice.notice}
      <div aria-live="polite">
        {warning && (
          <div className={styles.warning} id={warningId}>
            <div aria-hidden className={styles['warning-icon']}>
              <ExclamationCircleOutlined />
            </div>
            <div className={styles['warning-text']}>{warning}</div>
          </div>
        )}
      </div>
    </div>
  );

  return isPanelType ? (
    <Popover content={content} visible={activeKey === key}>
      <ObjectPanelItem.Item
        autoClose={false}
        content={
          <Button className={objectPanelItemStyles['number-item']} fill="outline" shape="rounded" size="mini">
            {hasMultiValue ? '-' : isInch ? units.convertUnit(value, 'inch', 'mm').toFixed(precision) : value}
          </Button>
        }
        id={key}
        label={title}
      />
    </Popover>
  ) : (
    content
  );
};

export default memo(NumberBlock);
