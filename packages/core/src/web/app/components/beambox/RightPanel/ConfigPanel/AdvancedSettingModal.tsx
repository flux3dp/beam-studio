import React, { useMemo, useState } from 'react';

import { Modal, Switch } from 'antd';

import { DEFAULT_LAYER_SPACING, LAYER_SPACING_LIMIT } from '@core/app/constants/innerEngraving';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import history from '@core/app/svgedit/history/history';
import undoManager from '@core/app/svgedit/history/undoManager';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import isDev from '@core/helpers/is-dev';
import { CUSTOM_PRESET_CONSTANT, getPromarkLimit, writeDataLayer } from '@core/helpers/layer/layer-config-helper';
import { getLayerByName } from '@core/helpers/layer/layer-helper';
import { uvFrequencyToPower } from '@core/helpers/layer/uvPowerFrequency';
import useI18n from '@core/helpers/useI18n';
import type { ConfigKey, ConfigKeyTypeMap } from '@core/interfaces/ILayerConfig';

import styles from './AdvancedSettingModal.module.scss';
import getInnerEngravingBlocks from './getInnerEngravingBlocks';
import GuideLabel from './guide/GuideLabel';
import GuideSection from './guide/GuideSection';
import initState from './initState';
import Input from './Input';
import { useIsPromarkUV } from './usePromarkLimit';

interface Props {
  onClose: () => void;
}

const AdvancedSettingModal = ({ onClose }: Props): React.JSX.Element => {
  const {
    beambox: {
      right_panel: { laser_panel: t },
    },
    global: tGlobal,
    inner_engraving_settings: tInnerEngraving,
  } = useI18n();
  const { getState, update } = useConfigPanelStore();
  const state = getState();
  const isInnerEngraving = useInnerEngravingActive();
  const [draftValue, setDraftValue] = useState({
    biDirectional: state.biDirectional,
    crossHatch: state.crossHatch,
    fillAngle: state.fillAngle,
    fillDwellAdaptive: state.fillDwellAdaptive,
    fillDwellTime: state.fillDwellTime,
    fillInterleave: state.fillInterleave,
    focus: state.focus,
    focusReverse: state.focusReverse,
    focusStep: state.focusStep,
    focusStepReverse: state.focusStepReverse,
    frequency: state.frequency,
    // absent outside inner engraving, where they are neither shown nor saved
    ...(isInnerEngraving && { stlMinLayerSpacing: state.stlMinLayerSpacing }),
    wobbleDiameter: state.wobbleDiameter,
    wobbleStep: state.wobbleStep,
  });
  const isDevMode = useMemo(() => isDev(), []);
  // inner engraving: adaptive spacing is a line-mode option (solid sits in the panel itself); there
  // are no filled paths and no wobble
  const { line: showAdaptiveSpacing } = getInnerEngravingBlocks(state, {
    hasStlPhoto: false,
    isInnerEngraving: isInnerEngraving && state.stlMode !== undefined,
  });
  const layerSpacing = state.stlLayerSpacing?.value ?? DEFAULT_LAYER_SPACING;
  // UV sets its power through the frequency, so the frequency lives here instead of the main panel
  const isPromarkUV = useIsPromarkUV();
  const frequencyLimit = useMemo(() => getPromarkLimit().frequency, []);
  const repeat = state.repeat.value;

  const handleSave = () => {
    const keys = [
      'fillAngle',
      'biDirectional',
      'crossHatch',
      'fillInterleave',
      'fillDwellTime',
      'fillDwellAdaptive',
      'wobbleStep',
      'wobbleDiameter',
      'focus',
      'focusReverse',
      'focusStep',
      'focusStepReverse',
      ...(isInnerEngraving ? (['stlMinLayerSpacing'] as const) : []),
    ] as const;

    const batchCmd = new history.BatchCommand('Change advanced setting');
    const frequencyChanged =
      isPromarkUV &&
      (state.frequency.value !== draftValue.frequency.value ||
        state.frequency.hasMultiValue !== draftValue.frequency.hasMultiValue);
    const linkedPower = frequencyChanged ? uvFrequencyToPower(draftValue.frequency.value) : 0;

    layerManager.getSelectedLayers().forEach((layerName) => {
      const layer = getLayerByName(layerName)!;

      keys.forEach((key) => {
        const draft = draftValue[key];

        if (!draft) return;

        if (state[key].value !== draft.value || state[key].hasMultiValue !== draft.hasMultiValue) {
          writeDataLayer(layer, key, draft.value, { batchCmd });
        }
      });

      if (frequencyChanged) {
        writeDataLayer(layer, 'frequency', draftValue.frequency.value, { batchCmd });
        writeDataLayer(layer, 'power', linkedPower, { batchCmd });
        writeDataLayer(layer, 'configName', CUSTOM_PRESET_CONSTANT, { batchCmd });
      }
    });

    if (!batchCmd.isEmpty()) {
      batchCmd.onAfter = initState;
      undoManager.addCommandToHistory(batchCmd);
    }

    update(
      frequencyChanged
        ? {
            ...draftValue,
            configName: { hasMultiValue: false, value: CUSTOM_PRESET_CONSTANT },
            power: { hasMultiValue: false, value: linkedPower },
          }
        : draftValue,
    );
    eventEmitterFactory.createEventEmitter('time-estimation-button').emit('SET_ESTIMATED_TIME', null);
    onClose();
  };

  const handleValueChange = <T extends ConfigKey>(key: T, value: ConfigKeyTypeMap[T]) => {
    setDraftValue((cur) => ({ ...cur, [key]: { hasMultiValue: false, value } }));
  };

  // lower focus / stepwise focusing on/off are encoded by the sign of focus/focusStep
  const focusOn = draftValue.focus.value > 0;
  const focusStepOn = draftValue.focusStep.value > 0;
  const setLowerFocus = (on: boolean) => {
    handleValueChange('focus', Math.abs(draftValue.focus.value) * (on ? 1 : -1));
  };
  const setFocusStep = (on: boolean) => {
    handleValueChange('focusStep', Math.abs(draftValue.focusStep.value) * (on ? 1 : -1));
  };

  // the fill pause is off while fillDwellTime is negative, which keeps the last used duration
  const fillDwellOn = draftValue.fillDwellTime.value > 0;
  const setFillDwell = (on: boolean) => {
    handleValueChange('fillDwellTime', Math.abs(draftValue.fillDwellTime.value) * (on ? 1 : -1));
  };

  // adaptive spacing is on while the minimum spacing is positive, starting at half the layer spacing
  const adaptiveSpacingOn = (draftValue.stlMinLayerSpacing?.value ?? 0) > 0;
  const setAdaptiveSpacing = (on: boolean) => {
    handleValueChange(
      'stlMinLayerSpacing',
      on ? Math.max(LAYER_SPACING_LIMIT.min, Math.round((layerSpacing / 2) * 1000) / 1000) : 0,
    );
  };

  // wobble on/off is encoded by the sign of wobbleStep/wobbleDiameter
  const wobbleOn = draftValue.wobbleStep.value > 0 && draftValue.wobbleDiameter.value > 0;
  const setWobble = (on: boolean) => {
    const sign = on ? 1 : -1;

    setDraftValue({
      ...draftValue,
      wobbleDiameter: { hasMultiValue: false, value: Math.abs(draftValue.wobbleDiameter.value) * sign },
      wobbleStep: { hasMultiValue: false, value: Math.abs(draftValue.wobbleStep.value) * sign },
    });
  };

  const groups = t.guide.groups;

  return (
    <Modal
      cancelText={tGlobal.cancel}
      centered
      maskClosable={false}
      okText={tGlobal.save}
      onCancel={onClose}
      onOk={handleSave}
      open
      title={t.advanced}
      width={440}
    >
      <div className={styles.container}>
        <GuideSection title={groups.optics}>
          {isPromarkUV && frequencyLimit && (
            <div className={styles.row}>
              <GuideLabel htmlFor="frequency" title={t.frequency} topic="uvFrequency" />
              <Input
                hasMultiValue={draftValue.frequency.hasMultiValue}
                id="frequency"
                isInch={false}
                max={frequencyLimit.max}
                min={frequencyLimit.min}
                onChange={(value) => handleValueChange('frequency', value)}
                precision={0}
                unit="kHz"
                value={draftValue.frequency.value}
              />
            </div>
          )}
          <div className={styles.row}>
            <GuideLabel htmlFor="lower-focus" title={t.lower_focus} topic="lowerFocus" />
            <Switch checked={focusOn} id="lower-focus" onChange={setLowerFocus} />
          </div>
          {isDevMode && focusOn && (
            <div className={styles.detail}>
              <GuideLabel htmlFor="lower-focus-rev" title={t.reverse} topic="reverse" />
              <Switch
                checked={draftValue.focusReverse.value}
                id="lower-focus-rev"
                onChange={() => handleValueChange('focusReverse', !draftValue.focusReverse.value)}
                size="small"
              />
            </div>
          )}
          {focusOn && (
            <div className={styles.detail}>
              <GuideLabel htmlFor="focus-adjustment" title={t.guide.offset} topic="lowerFocus" />
              <Input
                hasMultiValue={draftValue.focus.hasMultiValue}
                id="focus-adjustment"
                isInch={false}
                max={isDevMode ? 40 : 10}
                min={0.01}
                onChange={(value) => handleValueChange('focus', value)}
                precision={2}
                unit="mm"
                value={draftValue.focus.value}
              />
            </div>
          )}
          {repeat > 1 && (
            <>
              <div className={styles.row}>
                <GuideLabel htmlFor="focus-step-toggle" title={t.stepwise_focusing} topic="focusStep" />
                <Switch checked={focusStepOn} id="focus-step-toggle" onChange={setFocusStep} />
              </div>
              {isDevMode && focusStepOn && (
                <div className={styles.detail}>
                  <GuideLabel htmlFor="focus-step-rev" title={t.reverse} topic="reverse" />
                  <Switch
                    checked={draftValue.focusStepReverse.value}
                    id="focus-step-rev"
                    onChange={() => handleValueChange('focusStepReverse', !draftValue.focusStepReverse.value)}
                    size="small"
                  />
                </div>
              )}
              {focusStepOn && (
                <div className={styles.detail}>
                  <GuideLabel htmlFor="focus-step" title={t.z_step} topic="focusStep" />
                  <Input
                    hasMultiValue={draftValue.focusStep.hasMultiValue}
                    id="focus-step"
                    isInch={false}
                    max={isDevMode ? 40 : 10 / (repeat - 1)}
                    min={0.01}
                    onChange={(value) => handleValueChange('focusStep', value)}
                    precision={2}
                    unit="mm"
                    value={draftValue.focusStep.value}
                  />
                </div>
              )}
            </>
          )}
        </GuideSection>
        {showAdaptiveSpacing && (
          <GuideSection title={groups.slicing}>
            <div className={styles.row}>
              <GuideLabel
                htmlFor="stlAdaptiveSpacing"
                title={tInnerEngraving.adaptive_layer_height}
                topic="adaptiveSpacing"
              />
              <Switch
                checked={adaptiveSpacingOn}
                disabled={layerSpacing <= LAYER_SPACING_LIMIT.min}
                id="stlAdaptiveSpacing"
                onChange={setAdaptiveSpacing}
              />
            </div>
            {adaptiveSpacingOn && (
              <div className={styles.detail}>
                <GuideLabel htmlFor="stlMinLayerSpacing" title={tInnerEngraving.min_layer_height} topic="minSpacing" />
                <Input
                  hasMultiValue={draftValue.stlMinLayerSpacing?.hasMultiValue}
                  id="stlMinLayerSpacing"
                  isInch={false}
                  max={Math.max(LAYER_SPACING_LIMIT.min, layerSpacing - LAYER_SPACING_LIMIT.min)}
                  min={LAYER_SPACING_LIMIT.min}
                  onChange={(value) => handleValueChange('stlMinLayerSpacing', value)}
                  precision={3}
                  unit="mm"
                  value={draftValue.stlMinLayerSpacing?.value ?? 0}
                />
              </div>
            )}
          </GuideSection>
        )}
        {!isInnerEngraving && (
          <>
            <GuideSection title={groups.path}>
              <div className={styles.row}>
                <GuideLabel htmlFor="wobble" title={t.wobble} topic="wobble" />
                <Switch checked={wobbleOn} id="wobble" onChange={setWobble} />
              </div>
              {wobbleOn && (
                <>
                  <div className={styles.detail}>
                    <GuideLabel htmlFor="wobbleStep" title={t.wobble_step} topic="wobbleStep" />
                    <Input
                      hasMultiValue={draftValue.wobbleStep.hasMultiValue}
                      id="wobbleStep"
                      isInch={false}
                      max={1}
                      min={0.01}
                      onChange={(value) => handleValueChange('wobbleStep', value)}
                      precision={2}
                      step={0.01}
                      unit="mm"
                      value={draftValue.wobbleStep.value}
                    />
                  </div>
                  <div className={styles.detail}>
                    <GuideLabel htmlFor="wobbleDiameter" title={t.wobble_diameter} topic="wobbleDiameter" />
                    <Input
                      hasMultiValue={draftValue.wobbleDiameter.hasMultiValue}
                      id="wobbleDiameter"
                      isInch={false}
                      max={1}
                      min={0.1}
                      onChange={(value) => handleValueChange('wobbleDiameter', value)}
                      precision={1}
                      step={0.1}
                      unit="mm"
                      value={draftValue.wobbleDiameter.value}
                    />
                  </div>
                </>
              )}
            </GuideSection>
            <GuideSection hint={t.filled_path_only} title={t.fill_setting}>
              <div className={styles.row}>
                <GuideLabel htmlFor="fillAngle" title={t.fill_angle} topic="fillAngle" />
                <Input
                  hasMultiValue={draftValue.fillAngle.hasMultiValue}
                  id="fillAngle"
                  isInch={false}
                  max={360}
                  min={-360}
                  onChange={(value) => handleValueChange('fillAngle', value)}
                  precision={1}
                  unit="deg"
                  value={draftValue.fillAngle.value}
                />
              </div>
              <div className={styles.row}>
                <GuideLabel htmlFor="biDirectional" title={t.bi_directional} topic="bidirectional" />
                <Switch
                  checked={draftValue.biDirectional.value}
                  id="biDirectional"
                  onChange={(value) => handleValueChange('biDirectional', value)}
                />
              </div>
              <div className={styles.row}>
                <GuideLabel htmlFor="crossHatch" title={t.cross_hatch} topic="crossHatch" />
                <Switch
                  checked={draftValue.crossHatch.value}
                  id="crossHatch"
                  onChange={(value) => handleValueChange('crossHatch', value)}
                />
              </div>
            </GuideSection>
            <GuideSection hint={t.filled_path_only} title={groups.cooling}>
              <div className={styles.row}>
                <GuideLabel htmlFor="fillInterleave" title={t.fill_interleave} topic="interleave" />
                <Switch
                  checked={draftValue.fillInterleave.value}
                  id="fillInterleave"
                  onChange={(value) => handleValueChange('fillInterleave', value)}
                />
              </div>
              <div className={styles.row}>
                <GuideLabel htmlFor="fillDwell" title={t.fill_dwell} topic="dwell" />
                <Switch checked={fillDwellOn} id="fillDwell" onChange={setFillDwell} />
              </div>
              {fillDwellOn && (
                <>
                  <div className={styles.detail}>
                    <GuideLabel htmlFor="fillDwellTime" title={t.fill_dwell_time} topic="dwellTime" />
                    <Input
                      hasMultiValue={draftValue.fillDwellTime.hasMultiValue}
                      id="fillDwellTime"
                      isInch={false}
                      max={1000000}
                      min={1}
                      onChange={(value) => handleValueChange('fillDwellTime', value)}
                      precision={0}
                      step={1000}
                      unit="us"
                      value={draftValue.fillDwellTime.value}
                    />
                  </div>
                  <div className={styles.detail}>
                    <GuideLabel htmlFor="fillDwellAdaptive" title={t.fill_dwell_adaptive} topic="adaptiveDwell" />
                    <Switch
                      checked={draftValue.fillDwellAdaptive.value}
                      id="fillDwellAdaptive"
                      onChange={(value) => handleValueChange('fillDwellAdaptive', value)}
                      size="small"
                    />
                  </div>
                </>
              )}
            </GuideSection>
          </>
        )}
      </div>
    </Modal>
  );
};

export default AdvancedSettingModal;
