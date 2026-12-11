import React, { useId, useRef, useState } from 'react';

import { RightOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { Button as MobileButton } from 'antd-mobile';

import { PRESET_TITLE_ID } from '@core/app/components/beambox/RightPanel/ConfigPanel/ParameterTitle';
import ObjectPanelItem from '@core/app/components/beambox/RightPanel/ObjectPanelItem';
import objectPanelItemStyles from '@core/app/components/beambox/RightPanel/ObjectPanelItem.module.scss';
import showMaterialTestGenerator from '@core/app/components/Generators/showMaterialTestGenerator';
import { presetNames } from '@core/app/constants/presetNames';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import useI18n from '@core/helpers/useI18n';
import type { Preset } from '@core/interfaces/ILayerConfig';

import type { PickerCloseReason } from './MaterialPicker';
import MaterialPicker from './MaterialPicker';
import styles from './MaterialPickerTrigger.module.scss';
import type { ThumbnailKind } from './MaterialThumbnail';
import MaterialThumbnail from './MaterialThumbnail';
import { getPickerContext } from './pickerContext';

export interface MaterialPickerTriggerProps {
  /** what the preset slot shows now: the preset's name, Custom or Various Presets */
  currentLabel?: string;
  /** the preset currentLabel names; undefined for Custom and Various Presets */
  currentPreset?: Preset;
  /** object modal: stage the choice in the parent form (the panel's preset handler) */
  onStage?: (value: string) => void;
  type: 'default' | 'modal' | 'panel-item';
}

/**
 * The Preset slot of the parameter panel for a guided laser layer: the current preset and Choose
 * material, which opens the picker. Disabled with the reason while the selection cannot take one
 * guided choice. Focus comes back here when the picker or the generator it opened closes.
 */
const MaterialPickerTrigger = ({
  currentLabel,
  currentPreset,
  onStage,
  type,
}: MaterialPickerTriggerProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.material_picker;
  const reasonId = useId();
  const currentId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLDivElement>(null);
  const layerNames = useLayerStore((state) => state.selectedLayers);
  const module = useConfigPanelStore((state) => state.module);
  const isLoading = module.value === undefined;
  const { blockReason } = getPickerContext(layerNames);
  const reason = isLoading
    ? t.reading_layers
    : blockReason &&
      { loading: t.reading_layers, mixed_modules: t.mixed_modules, no_laser_layer: t.no_laser_layer }[blockReason];

  const focusLauncher = () => {
    const launcher = type === 'panel-item' ? itemRef.current : buttonRef.current;

    if (launcher?.isConnected) launcher.focus();
    // the target layers are gone and the panel with them: land on the parameter region
    else document.getElementById('layer-parameters')?.focus();
  };

  const handleClose = (closeReason: PickerCloseReason) => {
    setIsOpen(false);

    if (closeReason === 'generator') {
      // the picker's draft is discarded; cancelling the generator comes back to Choose material
      showMaterialTestGenerator(false, focusLauncher);

      return;
    }

    setTimeout(focusLauncher);
  };

  // the current material's swatch; a preset of My presets, or none (Custom, Various Presets), gets its tile
  const currentMaterial =
    currentPreset?.isDefault && currentPreset.key ? presetNames[currentPreset.key]?.material : undefined;
  const thumbnailKind: ThumbnailKind = currentMaterial
    ? 'material'
    : !currentPreset
      ? 'manual'
      : currentPreset.isDefault
        ? 'preset'
        : 'custom';

  const picker = isOpen && (
    <MaterialPicker onClose={handleClose} onStage={onStage} showGenerator={type === 'default'} type={type} />
  );

  if (type === 'panel-item') {
    return (
      <>
        <ObjectPanelItem.Item
          ariaLabel={`${lang.beambox.right_panel.laser_panel.presets}: ${currentLabel ?? ''}, ${reason ?? t.choose_material}`}
          content={
            <MobileButton className={objectPanelItemStyles['select-button']} fill="outline" shape="rounded" size="mini">
              <div className={objectPanelItemStyles['selected-content']}>
                {!reason && (
                  <MaterialThumbnail
                    className={styles['item-thumbnail']}
                    kind={thumbnailKind}
                    material={currentMaterial}
                    size={16}
                  />
                )}
                {reason ?? currentLabel}
                <RightOutlined />
              </div>
            </MobileButton>
          }
          id="material-picker-item"
          label={lang.beambox.right_panel.laser_panel.presets}
          onClick={() => {
            if (!reason) setIsOpen(true);
          }}
          ref={itemRef}
        />
        {picker}
      </>
    );
  }

  return (
    <div aria-labelledby={type === 'default' ? PRESET_TITLE_ID : undefined} className={styles.trigger} role="group">
      <MaterialThumbnail className={styles.thumbnail} kind={thumbnailKind} material={currentMaterial} size={24} />
      <span className={styles.current} id={currentId}>
        {currentLabel}
      </span>
      <Button
        aria-describedby={reason ? `${currentId} ${reasonId}` : currentId}
        className={styles.button}
        disabled={!!reason}
        onClick={() => setIsOpen(true)}
        ref={buttonRef}
        size="small"
      >
        {t.choose_material}
      </Button>
      {reason && (
        <span className={styles.reason} id={reasonId}>
          {reason}
        </span>
      )}
      {picker}
    </div>
  );
};

export default MaterialPickerTrigger;
