import React, { memo, useEffect, useMemo, useRef, useState } from 'react';

import type { SelectProps } from 'antd';
import { ConfigProvider, Modal } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { promarkModels } from '@core/app/actions/beambox/constant';
import presprayArea from '@core/app/actions/canvas/prespray-area';
import dialogCaller from '@core/app/actions/dialog-caller';
import { CraftEntry } from '@core/app/components/CraftTools/entry';
import CompareSamples from '@core/app/components/dialogs/MaterialTestGeneratorPanel/samples/CompareSamples';
import GeneratorArtwork from '@core/app/components/Generators/GeneratorArtwork';
import showMaterialTestGenerator from '@core/app/components/Generators/showMaterialTestGenerator';
import tutorialController from '@core/app/components/tutorials/tutorialController';
import { getAddOnInfo } from '@core/app/constants/addOn';
import { CAP_INTERVAL_LIMIT, LAYER_SPACING_LIMIT, POINT_SPACING_LIMIT } from '@core/app/constants/innerEngraving';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules, LayerModule, UVModules } from '@core/app/constants/layer-module/layer-modules';
import { printingModules } from '@core/app/constants/layer-module/layer-modules';
import tutorialConstants from '@core/app/constants/tutorial-constants';
import LayerPanelIcons from '@core/app/icons/layer-panel/LayerPanelIcons';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import history from '@core/app/svgedit/history/history';
import layerManager from '@core/app/svgedit/layer/layerManager';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import Select from '@core/app/widgets/AntdSelect';
import { useInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { useSupportedModules } from '@core/helpers/hooks/useSupportedModules';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import i18n from '@core/helpers/i18n';
import { doesLayerContainFill, isCutPreset, showCutLayerFillAlert } from '@core/helpers/layer/check-cut-layer-fill';
import {
  applyPreset,
  CUSTOM_PRESET_CONSTANT,
  getData,
  objectConfig,
  postPresetChange,
  resolvePresetConfig,
  writeDataLayer,
} from '@core/helpers/layer/layer-config-helper';
import { moveToOtherLayer } from '@core/helpers/layer/layer-helper';
import { useIsMaterialBrowserActive } from '@core/helpers/materials/isMaterialBrowserActive';
import { initMaterialBrowser, switchPresetDpiGroup } from '@core/helpers/materials/material-apply';
import { usePresetList } from '@core/helpers/presets/preset-helper';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import useForceUpdate from '@core/helpers/use-force-update';
import useI18n from '@core/helpers/useI18n';
import type { ConfigKey } from '@core/interfaces/ILayerConfig';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import ColorBlock from '../ColorBlock';
import ObjectPanelController from '../contexts/ObjectPanelController';
import MaterialPickerTrigger from '../MaterialPicker/MaterialPickerTrigger';
import { filterPresetOption, groupPresetOptions } from '../MaterialPicker/presetOptions';
import useMaterialPickerShown from '../MaterialPicker/useMaterialPickerShown';
import ObjectPanelItem from '../ObjectPanelItem';

import AdvancedBlock from './AdvancedBlock';
import AdvancedSettingButton from './AdvancedSettingButton';
import AirAssistBlock from './AirAssistBlock';
import styles from './ConfigPanel.module.scss';
import DevBlock from './DevBlock';
import DottingTimeBlock from './DottingTimeBlock';
import DpiBlock from './DpiBlock';
import EngravingModeBlock from './EngravingModeBlock';
import FillCapsBlock from './FillCapsBlock';
import FillIntervalBlock from './FillIntervalBlock';
import FrequencyBlock from './FrequencyBlock';
import getInnerEngravingBlocks from './getInnerEngravingBlocks';
import HalftoneBlock from './HalftoneBlock';
import initState from './initState';
import InkBlock from './InkBlock';
import MaterialChip from './MaterialChip';
import ModuleBlock from './ModuleBlock';
import MultipassBlock from './MultipassBlock';
import NumberBlock from './NumberBlock';
import ParameterTitle, { PRESET_TITLE_ID } from './ParameterTitle';
import PowerBlock from './PowerBlock';
import { getPresetUnavailableReason } from './presetAvailability';
import PulseWidthBlock from './PulseWidthBlock';
import RepeatBlock from './RepeatBlock';
import { applyDpiOverrides, applyFullColor, clearMinPower } from './sideEffects';
import SolidBlock from './SolidBlock';
import SpeedBlock from './SpeedBlock';
import { useIsPromarkUV } from './usePromarkLimit';
import UVLightConfigs from './UVConfigs/UVLightConfigs';
import UVPrintingConfigs from './UVConfigs/UVPrintingConfigs';

const PARAMETERS_CONSTANT = '';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

const timeEstimationButtonEventEmitter = eventEmitterFactory.createEventEmitter('time-estimation-button');

interface Props {
  UIType?: 'default' | 'modal' | 'panel-item';
}

// TODO: add test
const ConfigPanel = ({ UIType = 'default' }: Props): React.JSX.Element => {
  const selectedLayers = useLayerStore((state) => state.selectedLayers);
  const fullLang = useI18n();
  const lang = fullLang.beambox.right_panel.laser_panel;
  const tInnerEngraving = fullLang.inner_engraving_settings;
  const workarea = useWorkarea();
  const addOnInfo = useMemo(() => getAddOnInfo(workarea), [workarea]);
  const forceUpdate = useForceUpdate();
  const useMaterialBrowser = useIsMaterialBrowserActive();

  // Install the material resolver before postPresetChange when the preference changes.
  useEffect(() => {
    if (useMaterialBrowser) initMaterialBrowser();
  }, [useMaterialBrowser]);

  const [modalMoveLayerDest, setModalMoveLayerDest] = useState(selectedLayers[0]);
  const hiddenOptions = useMemo(
    () => [
      { key: lang.dropdown.parameters, label: lang.dropdown.parameters, value: PARAMETERS_CONSTANT },
      { key: lang.custom_preset, label: lang.custom_preset, value: lang.custom_preset },
      { key: lang.various_preset, label: lang.various_preset, value: lang.various_preset },
    ],
    [lang.dropdown.parameters, lang.custom_preset, lang.various_preset],
  );
  const { change, getState } = useConfigPanelStore();
  const supportedModules = useSupportedModules(workarea);
  const state = getState();
  const watt = useCanvasStore((s) => s.watt);
  const isDiodeEnabled = useDocumentStore((s) => !!s['enable-diode']);
  const generatorLinkRef = useRef<HTMLButtonElement>(null);

  // fhx2rf presets depend on the machine watt, which is set in Document Settings
  useEffect(() => {
    if (workarea !== 'fhx2rf') return;

    postPresetChange();
    initState();
  }, [workarea, watt]);

  const { module } = state;
  const { isLaser, isPrinting, isUV } = useMemo(() => {
    return {
      isLaser: laserModules.has(module.value),
      isPrinting: printingModules.has(module.value),
      isUV: UVModules.has(module.value),
    };
  }, [module.value]);
  const isPromark = useMemo(() => promarkModels.has(workarea), [workarea]);
  // UV fixes the pulse width and sets its power through the frequency, which moves to the advanced
  // settings; Q pulse width is a tuning parameter in the developer settings (DevBlock)
  const isPromarkUV = useIsPromarkUV();
  const isInnerEngraving = useInnerEngravingActive();
  const hasStlPhoto = useLayerStore((s) => s.hasStlPhoto);
  // until the panel state has been re-read after the mode turned on, it has no inner engraving keys
  const isInnerEngravingReady = isInnerEngraving && state.stlMode !== undefined;
  const innerEngravingBlocks = getInnerEngravingBlocks(state, {
    hasStlPhoto,
    isInnerEngraving: isInnerEngravingReady,
  });

  useEffect(() => {
    if (UIType === 'modal' && selectedLayers.length > 1) {
      const currentLayerName = layerManager.getCurrentLayerName();

      layerManager.setSelectedLayers([currentLayerName]);
    }
  }, [selectedLayers, UIType]);

  useEffect(() => {
    const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');

    if (module.value !== undefined) {
      canvasEvents.emit('select-module-changed', module.value);
    }
  }, [module.value, workarea]);

  useEffect(() => {
    if (!isPromark) {
      return () => {};
    }

    const canvasEvents = eventEmitterFactory.createEventEmitter('canvas');
    // the document itself (field size, layer values for the new source) is updated by
    // registerPromarkInfoListener, which runs first; this only re-reads the layers into the panel
    const updatePromarkInfo = () => initState();

    canvasEvents.on('promark-info-changed', updatePromarkInfo);

    return () => {
      canvasEvents.off('promark-info-changed', updatePromarkInfo);
    };
  }, [isPromark]);

  // the inner engraving keys are only read while the mode is on, so turning it on or off re-reads
  // the layers, as does its own preset model
  useEffect(() => {
    postPresetChange();
    presprayArea.togglePresprayArea();
    initState();
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [workarea, initState, isInnerEngraving]);

  useEffect(() => {
    initState(selectedLayers);
    setModalMoveLayerDest(selectedLayers[0]);
  }, [selectedLayers]);

  const presetList = usePresetList(workarea, module.value);
  const dropdownValue = useMemo(() => {
    const { configName: name, diode, ink, multipass, power, repeat, speed, zStep } = state;
    const hasMultiValueList = [speed, power, ink, repeat, diode, zStep, name, multipass];

    // multi select
    if (hasMultiValueList.some((item) => item.hasMultiValue)) {
      return lang.various_preset;
    }

    if (name.value === CUSTOM_PRESET_CONSTANT) {
      return lang.custom_preset;
    }

    const preset = presetList?.find((p) => name.value === p.key || name.value === p.name);

    if (!preset) {
      return lang.custom_preset;
    }

    if (name.value) {
      return preset.key ?? preset.name;
    }

    return PARAMETERS_CONSTANT;
  }, [state, lang, presetList]);

  const handleSelectPresets = (value: string) => {
    if (value === PARAMETERS_CONSTANT) {
      forceUpdate();

      return;
    }

    const preset = presetList.find((p) => value === p.key || value === p.name);

    if (!preset) {
      console.error('No such value', value);

      return;
    }

    // a picker left open, the keyboard or a touch may still pick a disabled preset: write nothing
    if (
      getPresetUnavailableReason(preset, {
        diode: getState().diode,
        isDiodeEnabled: !!useDocumentStore.getState()['enable-diode'],
      })
    ) {
      return;
    }

    const payload = {
      ...resolvePresetConfig(preset, { dpi: state.dpi.value, module: module.value }),
      configName: value,
      materialId: undefined,
      presetId: undefined,
    };

    timeEstimationButtonEventEmitter.emit('SET_ESTIMATED_TIME', null);
    change(payload);

    if (UIType !== 'modal') {
      const batchCmd = new history.BatchCommand('Change layer preset');

      selectedLayers.forEach((layerName: string) => {
        const layer = layerManager.getLayerElementByName(layerName)!;

        applyPreset(layer, preset, { batchCmd });
      });
      batchCmd.onAfter = initState;
      svgCanvas.addCommandToHistory(batchCmd);
    }

    const { isDefault, key } = preset;

    if (
      isDefault &&
      isCutPreset(key) &&
      selectedLayers.some((name) => {
        const layer = layerManager.getLayerElementByName(name);

        return layer && doesLayerContainFill(layer);
      })
    ) {
      showCutLayerFillAlert();
    }

    const { SET_PRESET_WOOD_CUTTING, SET_PRESET_WOOD_ENGRAVING } = tutorialConstants;

    if (SET_PRESET_WOOD_ENGRAVING === tutorialController.getNextStepRequirement()) {
      if (isDefault && /^wood_.*engraving$/.test(key!)) {
        tutorialController.handleNextStep();
      } else {
        alertCaller.popUp({ message: i18n.lang.tutorial.newUser.please_select_wood_engraving });
      }
    } else if (SET_PRESET_WOOD_CUTTING === tutorialController.getNextStepRequirement()) {
      if (isDefault && /^wood_.*cutting$/.test(key!)) {
        tutorialController.handleNextStep();
      } else {
        alertCaller.popUp({ message: i18n.lang.tutorial.newUser.please_select_wood_cutting });
      }
    }
  };

  const dropdownOptions = presetList.map((e) => {
    const reason = getPresetUnavailableReason(e, { diode: state.diode, isDiodeEnabled });

    return {
      key: e.key || e.name,
      label: e.name,
      value: e.key || e.name,
      // stays listed, with the reason on a second line; a layer already using it keeps it
      ...(reason && {
        'aria-disabled': true,
        'aria-label': `${e.name}, ${reason}`,
        description: reason,
        disabled: true,
      }),
    };
  }) as Array<{ description?: string; disabled?: boolean; key: string; label: string; value: string }>;
  const renderPresetOption: SelectProps['optionRender'] = ({ data, label }) =>
    data.description ? (
      <div className={styles['preset-option']}>
        <span>{label}</span>
        <span className={styles['preset-option-reason']}>{data.description}</span>
      </div>
    ) : (
      label
    );
  // a guided laser layer chooses through the material picker instead of the flat list
  const isMaterialPickerShown = useMaterialPickerShown(module.value);
  const currentPresetLabel = [...hiddenOptions, ...dropdownOptions].find(({ value }) => value === dropdownValue)?.label;
  // the preset the slot names, for the picker's material swatch; none for Custom or Various Presets
  const currentPreset =
    dropdownValue === lang.custom_preset || dropdownValue === lang.various_preset
      ? undefined
      : presetList?.find((p) => (p.key ?? p.name) === dropdownValue);
  const displayName = selectedLayers.length === 1 ? toDisplayLayerName(selectedLayers[0]) : lang.multi_layer;
  // the merged module is the current layer's: with a mixed selection, check every layer
  const isAllLaser = module.hasMultiValue
    ? selectedLayers.every((name) => {
        const layer = layerManager.getLayerElementByName(name);

        return !layer || laserModules.has(getData(layer, 'module') as LayerModuleType);
      })
    : isLaser;
  const openMaterialTestGenerator = () =>
    showMaterialTestGenerator(isInnerEngraving, () => {
      if (generatorLinkRef.current?.isConnected) generatorLinkRef.current.focus();
    });

  const commonContent = (
    <>
      {(isPrinting || isUV) && <HalftoneBlock type={UIType} />}
      {isLaser && <PowerBlock type={UIType} />}
      {(isPrinting || isUV) && <InkBlock type={UIType} />}
      {isInnerEngravingReady && <EngravingModeBlock type={UIType} />}
      {/* a dot has no speed; in inner engraving only slice contours are travelled */}
      {(!isInnerEngraving || innerEngravingBlocks.line) && <SpeedBlock type={UIType} />}
      {isLaser && !isInnerEngraving && <DpiBlock type={UIType} />}
      {isPromark && (!isInnerEngraving || innerEngravingBlocks.dot) && <DottingTimeBlock type={UIType} />}
      {innerEngravingBlocks.dot && (
        <NumberBlock
          configKey="stlPointSpacing"
          guide="pointSpacing"
          id="stlPointSpacing"
          max={POINT_SPACING_LIMIT.max}
          min={POINT_SPACING_LIMIT.min}
          precision={3}
          title={tInnerEngraving.point_spacing}
          type={UIType}
          unit="mm"
        />
      )}
      {innerEngravingBlocks.solid && <SolidBlock type={UIType} />}
      {innerEngravingBlocks.layerSpacing && (
        <NumberBlock
          configKey="stlLayerSpacing"
          guide={innerEngravingBlocks.line ? 'layerSpacing' : 'shellSpacing'}
          id="stlLayerSpacing"
          max={LAYER_SPACING_LIMIT.max}
          min={LAYER_SPACING_LIMIT.min}
          precision={3}
          title={tInnerEngraving.layer_height}
          type={UIType}
          unit="mm"
        />
      )}
      {innerEngravingBlocks.fillCaps && <FillCapsBlock type={UIType} />}
      {innerEngravingBlocks.capInterval && (
        <NumberBlock
          configKey="stlCapInterval"
          forceUsePropsUnit
          guide="capInterval"
          id="stlCapInterval"
          max={CAP_INTERVAL_LIMIT.max}
          min={CAP_INTERVAL_LIMIT.min}
          precision={4}
          step={0.0001}
          title={lang.fill_interval}
          type={UIType}
          unit="mm"
        />
      )}
      {/* only paths are filled, and an inner engraving layer holds none */}
      {(isPromark || workarea === 'fbg1') && !isInnerEngraving && <FillIntervalBlock type={UIType} />}
      {(isPrinting || isUV) && <MultipassBlock type={UIType} />}
      {addOnInfo.airAssist && isLaser && <AirAssistBlock type={UIType} />}
      {isPromark && !isPromarkUV && <PulseWidthBlock type={UIType} />}
      {isPromark && !isPromarkUV && <FrequencyBlock type={UIType} />}
      {!isInnerEngraving && <RepeatBlock type={UIType} />}
      {isPromark && <AdvancedSettingButton type={UIType} />}
      {isUV && <UVPrintingConfigs type={UIType} />}
      {workarea === 'fuv1' && <UVLightConfigs type={UIType} />}
    </>
  );

  const getContent = () => {
    if (UIType === 'default') {
      const heading =
        selectedLayers.length >= 2
          ? sprintf(lang.parameters_for_layers, { count: selectedLayers.length })
          : sprintf(lang.preset_setting, displayName);

      return (
        <div className={styles['config-panel']} id="laser-panel">
          {/* names the parameter scroll region in LayerPanel */}
          <div className={classNames(styles.layername, 'hidden-mobile')} id="layer-parameters-title">
            <span title={heading}>{heading}</span>
          </div>
          <ModuleBlock />
          {module.value !== LayerModule.UV_PRINT && (
            <>
              <div className={styles.container} data-field-group id="layer-parameters">
                <div>
                  <ParameterTitle />
                  <div className={styles['preset-dropdown-container']}>
                    {useMaterialBrowser ? (
                      <MaterialChip UIType={UIType} />
                    ) : isMaterialPickerShown ? (
                      <MaterialPickerTrigger
                        currentLabel={currentPresetLabel}
                        currentPreset={currentPreset}
                        type={UIType}
                      />
                    ) : (
                      <Select
                        aria-labelledby={PRESET_TITLE_ID}
                        className={styles['preset-dropdown']}
                        filterOption={filterPresetOption}
                        id="laser-config-dropdown"
                        onChange={handleSelectPresets}
                        optionRender={renderPresetOption}
                        options={[
                          ...hiddenOptions.filter((option) => option.value === dropdownValue),
                          ...groupPresetOptions(presetList, dropdownOptions, fullLang),
                        ]}
                        placement="bottomRight"
                        popupClassName={styles['preset-menu']}
                        popupMatchSelectWidth={false}
                        showSearch
                        value={dropdownValue}
                      />
                    )}
                  </div>
                  {isAllLaser && (
                    <button
                      className={styles['generator-link']}
                      onClick={openMaterialTestGenerator}
                      ref={generatorLinkRef}
                      type="button"
                    >
                      <span aria-hidden className={styles['generator-icon']}>
                        <GeneratorArtwork id="material-test" />
                      </span>
                      <span>{fullLang.generators.material_test_generator}</span>
                    </button>
                  )}
                  {isAllLaser && !isInnerEngraving && (
                    <div style={{ display: 'flex', flexWrap: 'wrap' }}>
                      <CraftEntry className={styles['generator-link']} tool="inspect" />
                      <CraftEntry className={styles['generator-link']} tool="slots" />
                    </div>
                  )}
                  {isAllLaser && workarea === 'fbm1' && <CompareSamples className={styles['generator-link']} />}
                </div>
                {commonContent}
              </div>
              <AdvancedBlock type={UIType} />
              <DevBlock type={UIType} />
            </>
          )}
        </div>
      );
    }

    if (UIType === 'panel-item') {
      return (
        <>
          {supportedModules.length > 1 && (
            <div className={styles['item-group']}>
              <ModuleBlock />
              <ObjectPanelItem.Divider />
            </div>
          )}
          {module.value !== LayerModule.UV_PRINT && (
            <div className={styles['item-group']}>
              {useMaterialBrowser ? (
                <MaterialChip UIType={UIType} />
              ) : isMaterialPickerShown ? (
                <MaterialPickerTrigger currentLabel={currentPresetLabel} currentPreset={currentPreset} type={UIType} />
              ) : (
                <ObjectPanelItem.Select
                  id="laser-config-dropdown"
                  label={lang.presets}
                  onChange={handleSelectPresets as any}
                  options={[...dropdownOptions, ...hiddenOptions.filter((option) => option.value === dropdownValue)]}
                  selected={
                    dropdownOptions.find((option) => option.value === dropdownValue) || {
                      label: dropdownValue!,
                      value: dropdownValue!,
                    }
                  }
                />
              )}
              {commonContent}
            </div>
          )}
        </>
      );
    }

    const onClose = () => {
      dialogCaller.popDialogById('config-panel');
      ObjectPanelController.updateActiveKey(null);
    };
    const onSave = (): void => {
      const saveDataAndClose = () => {
        const batchCmd = new history.BatchCommand('Change layer parameter');
        const current = getState();
        // blocks defer layer writes when type is 'modal', so persist every key that differs from the layer
        const keys = (Object.keys(current) as ConfigKey[]).filter((key) => !objectConfig.includes(key));
        let fullColorToggled = false;

        selectedLayers.forEach((layerName: string) => {
          const layer = layerManager.getLayerElementByName(layerName)!;
          // untouched keys with differing per-layer values keep them; any edit clears hasMultiValue
          const changedKeys = keys.filter(
            (key) => !current[key].hasMultiValue && getData(layer, key, true) !== current[key].value,
          );

          // side effects the blocks apply while editing, replayed here for the deferred writes:
          // dpi & fullcolor first, so the writes below (the user's own edits) win over them
          if (changedKeys.includes('dpi')) {
            applyDpiOverrides(layer, getData(layer, 'dpi')!, current.dpi.value, workarea, batchCmd);

            if (!changedKeys.includes('presetId')) switchPresetDpiGroup(layer, current.dpi.value, { batchCmd });
          }

          if (changedKeys.includes('fullcolor')) {
            applyFullColor(layer, current.fullcolor.value, batchCmd);
            fullColorToggled = true;
          }

          changedKeys.forEach((key) => {
            // fullcolor is written by applyFullColor, writing it again only adds a no-op undo step
            if (key === 'fullcolor') return;

            writeDataLayer(layer, key, current[key].value as any, { applyPrinting: true, batchCmd });
          });

          if (changedKeys.includes('power')) clearMinPower(layer, current.power.value, batchCmd);
        });

        if (fullColorToggled) layerManager.resync();

        batchCmd.onAfter = initState;
        svgCanvas.addCommandToHistory(batchCmd);
        onClose();
      };

      if (modalMoveLayerDest !== selectedLayers[0]) {
        moveToOtherLayer(modalMoveLayerDest, saveDataAndClose);
      } else {
        saveDataAndClose();
      }
    };
    const layerOptions = [];
    const allLayers = layerManager.getAllLayers();

    for (let i = allLayers.length - 1; i >= 0; i -= 1) {
      const layer = allLayers[i];
      const layerElement = layer.getGroup();
      const layerName = layer.getName();
      const layerDisplayName = layer.getDisplayName();
      const layerModule = getData(layerElement, 'module') as LayerModuleType;
      const isFullColor = getData(layerElement, 'fullcolor')!;
      const color = getData(layerElement, 'color') ?? '#333333';

      layerOptions.push(
        <Select.Option key={layerName} label={layerDisplayName} value={layerName}>
          <div className={styles.option}>
            <ColorBlock color={isFullColor ? 'fullcolor' : color} size="mini" />
            {printingModules.has(layerModule) ? <LayerPanelIcons.Print /> : <LayerPanelIcons.Laser />}
            <span>{layerDisplayName}</span>
          </div>
        </Select.Option>,
      );
    }

    return (
      <ConfigProvider theme={{ components: { Button: { borderRadius: 100, controlHeight: 30 } } }}>
        <Modal
          cancelText={i18n.lang.beambox.tool_panels.cancel}
          centered
          className={styles.modal}
          okText={i18n.lang.beambox.tool_panels.confirm}
          onCancel={onClose}
          onOk={onSave}
          open
          title={lang.preset_setting_title}
        >
          {modalMoveLayerDest && (
            <div className={styles['change-layer']}>
              <span className={styles.title}>{i18n.lang.beambox.right_panel.layer_panel.current_layer}:</span>
              <Select className={styles.select} defaultValue={modalMoveLayerDest} disabled>
                {layerOptions}
              </Select>
            </div>
          )}
          {allLayers.length > 1 && (
            <div className={styles['change-layer']}>
              <span className={styles.title}>{i18n.lang.beambox.right_panel.layer_panel.move_elems_to}</span>
              <Select
                className={styles.select}
                onChange={(layerName) => setModalMoveLayerDest(layerName)}
                popupMatchSelectWidth={false}
                value={modalMoveLayerDest}
              >
                {layerOptions}
              </Select>
            </div>
          )}
          {module.value !== LayerModule.UV_PRINT && (
            <>
              <div className={styles.params} data-field-group>
                {useMaterialBrowser ? (
                  <MaterialChip UIType={UIType} />
                ) : isMaterialPickerShown ? (
                  <MaterialPickerTrigger
                    currentLabel={currentPresetLabel}
                    currentPreset={currentPreset}
                    onStage={handleSelectPresets}
                    type={UIType}
                  />
                ) : (
                  <ConfigProvider theme={{ components: { Select: { borderRadius: 100, controlHeight: 30 } } }}>
                    <Select
                      aria-label={lang.presets}
                      className={styles.select}
                      id="laser-config-dropdown"
                      onChange={handleSelectPresets}
                      optionRender={renderPresetOption}
                      options={[
                        ...dropdownOptions,
                        ...hiddenOptions.filter((option) => option.value === dropdownValue),
                      ]}
                      value={dropdownValue}
                    />
                  </ConfigProvider>
                )}
                {commonContent}
              </div>
              <AdvancedBlock type={UIType} />
              <DevBlock type={UIType} />
            </>
          )}
        </Modal>
      </ConfigProvider>
    );
  };

  return getContent();
};

export default memo(ConfigPanel);
