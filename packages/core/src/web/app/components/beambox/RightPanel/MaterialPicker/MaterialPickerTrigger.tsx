import React, { use, useId, useRef, useState } from 'react';

import { DownOutlined } from '@ant-design/icons';
import classNames from 'classnames';

import { PRESET_TITLE_ID } from '@core/app/components/beambox/RightPanel/ConfigPanel/ParameterTitle';
import { ObjectPanelContext } from '@core/app/components/beambox/RightPanel/contexts/ObjectPanelContext';
import HintTooltip from '@core/app/components/beambox/RightPanel/HintTooltip';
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
  const isPhone = type === 'panel-item';
  const { updateActiveKey } = use(ObjectPanelContext);
  const layerNames = useLayerStore((state) => state.selectedLayers);
  const module = useConfigPanelStore((state) => state.module);
  const isLoading = module.value === undefined;
  const { blockReason } = getPickerContext(layerNames);
  const reason = isLoading
    ? t.reading_layers
    : blockReason &&
      { loading: t.reading_layers, mixed_modules: t.mixed_modules, no_laser_layer: t.no_laser_layer }[blockReason];

  const focusLauncher = () => {
    const launcher = buttonRef.current;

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

  const value = currentLabel || t.choose_material;
  const hint = [t.choose_material, currentLabel, reason].filter(Boolean).join(' · ');

  return (
    <div
      aria-labelledby={type === 'default' ? PRESET_TITLE_ID : undefined}
      className={classNames(styles.trigger, { [styles.phone]: isPhone })}
      role="group"
    >
      <HintTooltip title={isOpen ? undefined : hint}>
        <button
          aria-describedby={reason ? `${currentId} ${reasonId}` : currentId}
          aria-haspopup="dialog"
          aria-label={t.choose_material}
          className={styles.button}
          disabled={!!reason}
          id={isPhone ? 'material-picker-item' : undefined}
          onClick={() => {
            if (isPhone) updateActiveKey(null);

            setIsOpen(true);
          }}
          ref={buttonRef}
          type="button"
        >
          <span className={styles.field}>
            <MaterialThumbnail kind={thumbnailKind} material={currentMaterial} size={isPhone ? 16 : 24} />
            <span className={styles.current} id={currentId}>
              {value}
            </span>
            <DownOutlined aria-hidden className={styles.chevron} />
          </span>
          {isPhone && (
            <span className={styles.caption} id={reason ? reasonId : undefined}>
              {reason || lang.beambox.right_panel.laser_panel.presets}
            </span>
          )}
        </button>
      </HintTooltip>
      {reason && !isPhone && (
        <span className={styles.reason} id={reasonId}>
          {reason}
        </span>
      )}
      {isOpen && (
        <MaterialPicker onClose={handleClose} onStage={onStage} showGenerator={type === 'default'} type={type} />
      )}
    </div>
  );
};

export default MaterialPickerTrigger;
