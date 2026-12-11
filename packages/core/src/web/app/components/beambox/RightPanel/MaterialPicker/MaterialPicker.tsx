import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { CheckOutlined, SearchOutlined } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input, Modal } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';
import { useShallow } from 'zustand/react/shallow';

import { getPresetUnavailableReason } from '@core/app/components/beambox/RightPanel/ConfigPanel/presetAvailability';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useConfigPanelStore } from '@core/app/stores/configPanel';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useLayerStore } from '@core/app/stores/layer/layerStore';
import { useStorageStore } from '@core/app/stores/storageStore';
import { toDisplayLayerName } from '@core/app/svgedit/layer/layerNames';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { getPresetsList, usePresetList } from '@core/helpers/presets/preset-helper';
import useI18n from '@core/helpers/useI18n';

import { applyMaterialPreset } from './applyMaterialPreset';
import type { MaterialIndex, MaterialVariant, PickerEntry, PresetIdentity, SearchResult } from './materialIndex';
import { buildMaterialIndex, findPresetByIdentity, getIdentityValue, searchMaterialIndex } from './materialIndex';
import styles from './MaterialPicker.module.scss';
import MaterialThumbnail from './MaterialThumbnail';
import type { PickerContext, StagedValues } from './pickerContext';
import { getMachineLabel, getPickerContext, getTargetsDiode } from './pickerContext';
import { getReviewRows } from './review';
import ReviewTable from './ReviewTable';

export type PickerCloseReason = 'applied' | 'cancelled' | 'generator' | 'target_missing';

export interface MaterialPickerProps {
  onClose: (reason: PickerCloseReason) => void;
  /** Object modal: hand the choice to the parent form, which writes it only on its own Confirm */
  onStage?: (value: string) => void;
  /** The default all-laser panel offers the Material Test Generator when nothing matches */
  showGenerator?: boolean;
  type: 'default' | 'modal' | 'panel-item';
}

/** In the object modal the parent's draft (dpi, module, diode) decides the values, not the layer. */
const getStaged = (type: MaterialPickerProps['type']): StagedValues | undefined => {
  if (type !== 'modal') return undefined;

  const { diode, dpi, module } = useConfigPanelStore.getState();

  return { diode: diode.value, dpi: dpi.value, module: module.value };
};

const getListModule = (context: PickerContext) =>
  context.module ?? useConfigPanelStore.getState().module.value ?? LayerModule.LASER_UNIVERSAL;

const isVariant = (entry: PickerEntry): entry is MaterialVariant => 'rowLabel' in entry;

/** The row of the list for the layer's preset (a built-in key or a custom name), if it is listed. */
const findCurrentEntry = (index: MaterialIndex, value: string | undefined): PickerEntry | undefined => {
  if (!value) return undefined;

  const builtin = index.materials
    .flatMap(({ variants }) => variants)
    .find(({ identity }) => identity.kind === 'builtin' && identity.key === value);

  return builtin ?? index.custom.find(({ identity }) => identity.kind === 'custom' && identity.name === value);
};

/**
 * Choose material (docs/prd/material-picker.md): one list of every visible preset, My presets first,
 * then each material with its thicknesses and processes; choosing a row shows the settings it would
 * apply beside the list. Browsing reads only; Apply writes once, after checking the selection,
 * document and preset list are still what was reviewed.
 */
const MaterialPicker = ({ onClose, onStage, showGenerator = false, type }: MaterialPickerProps): React.JSX.Element => {
  const lang = useI18n();
  const t = lang.material_picker;
  const baseId = useId();
  const isInch = useStorageStore((state) => state.isInch);
  const layerNames = useLayerStore((state) => state.selectedLayers);
  const configName = useConfigPanelStore((state) => state.configName);

  // arrow keys and Delete/Backspace move through the list here, not the canvas selection
  useNewShortcutsScope();

  // re-render on whatever the context reads; the values themselves come from the live document
  useConfigPanelStore(useShallow((state) => [state.diode, state.dpi, state.module]));
  useDocumentStore(useShallow((state) => [state.workarea, state['enable-diode']]));
  useCanvasStore((state) => state.watt);

  const context = getPickerContext(layerNames, getStaged(type));
  const presetList = usePresetList(context.workarea, getListModule(context));
  const { index, isCatalogueUnavailable } = useMemo(() => {
    try {
      return { index: buildMaterialIndex(presetList, { isInch, lang }), isCatalogueUnavailable: false };
    } catch (error) {
      console.error('Failed to build the material index', error);

      return {
        index: buildMaterialIndex(presetList, { grouped: false, isInch, lang }),
        isCatalogueUnavailable: true,
      };
    }
  }, [presetList, isInch, lang]);

  const diode = getTargetsDiode(context.targets);
  const getReason = (entry: PickerEntry): null | string => {
    if (entry.ambiguous) return t.preset_names_overlap;

    return getPresetUnavailableReason(entry.preset, { diode, isDiodeEnabled: context.isDiodeEnabled });
  };
  const blockMessage = context.blockReason
    ? {
        loading: t.reading_layers,
        mixed_modules: t.mixed_modules,
        no_laser_layer: t.no_laser_layer,
      }[context.blockReason]
    : null;

  const [query, setQuery] = useState('');
  // the layer's own preset starts selected, so its settings are in view from the start
  const [selectedId, setSelectedId] = useState<null | string>(() => {
    const current = configName.hasMultiValue ? undefined : findCurrentEntry(index, configName.value);

    return current && !blockMessage && !getReason(current) ? current.id : null;
  });
  const [notice, setNotice] = useState<null | string>(null);
  const searchRef = useRef<InputRef>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef({ presetList, signature: context.signature });

  const resetToStart = (message: string) => {
    setSelectedId(null);
    setNotice(message);
  };

  // the selection, document, module, dpi or preset list changed under an open picker: what was
  // reviewed no longer holds, start again with the new context; close when no target is left
  useEffect(() => {
    const draft = draftRef.current;

    if (draft.signature === context.signature && draft.presetList === presetList) return;

    draftRef.current = { presetList, signature: context.signature };

    if (context.targets.length === 0) {
      onClose('target_missing');

      return;
    }

    resetToStart(t.context_changed);
    // eslint-disable-next-line hooks/exhaustive-deps
  }, [context.signature, presetList]);

  useEffect(() => {
    searchRef.current?.focus();

    // bring the layer's own preset into the middle of the list
    const list = listRef.current;
    const current = selectedId ? list?.querySelector<HTMLElement>(`[data-entry-id="${selectedId}"]`) : null;

    if (list && current) list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
    // eslint-disable-next-line hooks/exhaustive-deps
  }, []);

  const isSelectable = (entry: PickerEntry) => !blockMessage && !getReason(entry);
  const getRows = ({ custom, materials }: SearchResult): PickerEntry[] => [
    ...custom,
    ...materials.flatMap(({ variants }) => variants),
  ];
  const result = searchMaterialIndex(index, query);
  // a chosen row the search hides is kept for when it shows again, but is not what Apply applies
  const selected = getRows(result).find(({ id }) => id === selectedId);
  const applyIdentity = selected && isSelectable(selected) ? selected.identity : null;

  const select = (id: string) => {
    setSelectedId(id);
    setNotice(null);
  };

  const handleQueryChange = (value: string) => {
    setQuery(value);

    // a search down to one choice chooses it, which still waits for Apply, and stays chosen when
    // the search is cleared
    const rows = getRows(searchMaterialIndex(index, value));
    const selectable = rows.filter(isSelectable);

    if (value.trim() && selectable.length === 1 && !rows.some(({ id }) => id === selectedId)) {
      select(selectable[0].id);
    }
  };

  const handleApply = (identity: PresetIdentity) => {
    // revalidate against the live document right before writing or staging
    const live = getPickerContext(useLayerStore.getState().selectedLayers, getStaged(type));

    if (live.targets.length === 0) {
      onClose('target_missing');

      return;
    }

    const liveList = getPresetsList(live.workarea, getListModule(live));
    const preset = findPresetByIdentity(liveList, identity);
    const unavailable =
      !preset ||
      !!live.blockReason ||
      !!getPresetUnavailableReason(preset, {
        diode: getTargetsDiode(live.targets),
        isDiodeEnabled: live.isDiodeEnabled,
      });

    if (unavailable || live.signature !== draftRef.current.signature || liveList !== draftRef.current.presetList) {
      draftRef.current = { presetList: liveList, signature: live.signature };
      resetToStart(t.context_changed);

      return;
    }

    if (type === 'modal') {
      onStage?.(getIdentityValue(identity));
      onClose('applied');

      return;
    }

    const applied = applyMaterialPreset(
      live.targets.map(({ name }) => name),
      preset!,
    );

    if (applied === 'failed') {
      resetToStart(t.apply_failed);

      return;
    }

    onClose(applied);
  };

  const applyLabel =
    type === 'modal'
      ? t.use_these_settings
      : context.targets.length > 1
        ? sprintf(t.apply_to_layers, { count: context.targets.length })
        : t.apply_to_layer;
  const machineLabel = getMachineLabel(context.workarea, context.module);
  const targetLabel =
    context.targets.length === 1
      ? toDisplayLayerName(context.targets[0].name)
      : sprintf(t.layer_count, { count: context.targets.length });
  const radioName = `${baseId}-preset`;

  /** One choice: a radio row; a preset that cannot be used stays listed, disabled, with its reason. */
  const renderOption = (entry: PickerEntry, text: React.ReactNode) => {
    const reason = getReason(entry);
    const reasonId = `${baseId}-${entry.id}-reason`;
    const isChecked = selected?.id === entry.id;
    const isDisabled = !isSelectable(entry);

    return (
      <div className={styles.option} key={entry.id}>
        <label
          className={classNames(styles['option-label'], {
            [styles.disabled]: isDisabled,
            [styles.selected]: isChecked,
          })}
          data-entry-id={entry.id}
        >
          <input
            aria-describedby={reason ? reasonId : undefined}
            checked={isChecked}
            className={styles['option-input']}
            disabled={isDisabled}
            name={radioName}
            onChange={() => select(entry.id)}
            type="radio"
            value={entry.id}
          />
          <span className={styles['option-text']}>{text}</span>
          <CheckOutlined aria-hidden className={styles.check} />
        </label>
        {reason && (
          <div className={styles.reason} id={reasonId}>
            {reason}
          </div>
        )}
      </div>
    );
  };

  const renderVariantText = ({ rowLabel, rowThickness }: MaterialVariant) =>
    rowThickness ? (
      <>
        <span className={styles.thickness}>{rowThickness}</span>
        {rowLabel.slice(rowThickness.length)}
      </>
    ) : (
      rowLabel
    );

  const renderGroup = (
    key: string,
    label: string,
    thumbnail: React.ReactNode,
    entries: PickerEntry[],
    getText: (entry: PickerEntry) => React.ReactNode,
  ) => {
    const headingId = `${baseId}-group-${key}`;

    return (
      <div className={styles.group} key={key}>
        <h3 className={styles['group-title']} id={headingId}>
          {thumbnail}
          <span className={styles['group-label']}>{label}</span>
        </h3>
        <div aria-labelledby={headingId} className={styles.options} role="radiogroup">
          {entries.map((entry) => renderOption(entry, getText(entry)))}
        </div>
      </div>
    );
  };

  const renderList = () => {
    if (result.count === 0 && query.trim()) {
      return (
        <div className={styles.empty}>
          <p className={styles.message}>{t.no_matches}</p>
          <div className={styles['empty-actions']}>
            <Button
              onClick={() => {
                handleQueryChange('');
                searchRef.current?.focus();
              }}
            >
              {t.clear_search}
            </Button>
            {showGenerator && (
              <Button onClick={() => onClose('generator')}>{lang.generators.material_test_generator}</Button>
            )}
          </div>
        </div>
      );
    }

    if (result.count === 0) return !isCatalogueUnavailable && <p className={styles.message}>{t.no_materials}</p>;

    return (
      <>
        {result.custom.length > 0 &&
          renderGroup(
            'custom',
            t.my_presets,
            <MaterialThumbnail kind="custom" />,
            result.custom,
            (entry) => entry.label,
          )}
        {result.materials.map((group) =>
          renderGroup(
            group.id,
            group.label,
            <MaterialThumbnail kind={group.material ? 'material' : 'preset'} material={group.material} />,
            group.variants,
            (entry) => (isVariant(entry) ? renderVariantText(entry) : entry.label),
          ),
        )}
      </>
    );
  };

  /** Under the chosen row's name: its thickness and process, or where it comes from. */
  const getPreviewMeta = (entry: PickerEntry): string => {
    // a custom name can look like an official material: its source stays in sight
    if (entry.identity.kind === 'custom') return t.my_presets;

    if (!isVariant(entry) || !entry.material) return t.preset_list;

    // a row that kept its full label (two presets alike) says it in full here too
    if (entry.rowLabel === entry.label) return entry.label;

    return [entry.thicknessLabel, entry.processLabel].filter(Boolean).join(' · ');
  };

  const renderPreview = () => {
    if (!selected) {
      return (
        <div className={styles['preview-empty']}>
          <MaterialThumbnail kind="preset" size={48} />
          <p>{t.select_preset_hint}</p>
        </div>
      );
    }

    const variant = isVariant(selected) && selected.material ? selected : null;

    return (
      <>
        <div className={styles['preview-head']}>
          <MaterialThumbnail
            kind={variant ? 'material' : selected.identity.kind === 'custom' ? 'custom' : 'preset'}
            material={variant?.material}
            size={48}
          />
          <div className={styles['preview-heading']}>
            <h3 className={styles['preview-title']}>{variant?.materialLabel ?? selected.label}</h3>
            <p className={styles['preview-meta']}>{getPreviewMeta(selected)}</p>
          </div>
        </div>
        <ReviewTable rows={getReviewRows(selected.preset, context.targets, { isInch, lang })} />
      </>
    );
  };

  const getStatus = (): string => {
    if (notice) return notice;

    if (blockMessage) return blockMessage;

    if (query.trim()) return result.count === 1 ? t.result_count_one : sprintf(t.result_count, { count: result.count });

    if (selected && isVariant(selected) && selected.materialLabel) {
      return [selected.materialLabel, selected.rowLabel].join(' · ');
    }

    return selected?.label ?? '';
  };

  return (
    <Modal
      centered
      className={styles.modal}
      footer={
        <div className={styles.footer}>
          <Button onClick={() => onClose('cancelled')}>{lang.alert.cancel}</Button>
          <Button disabled={!applyIdentity} onClick={() => applyIdentity && handleApply(applyIdentity)} type="primary">
            {applyLabel}
          </Button>
        </div>
      }
      onCancel={() => onClose('cancelled')}
      open
      title={<span className={styles.title}>{t.choose_material}</span>}
      width={760}
    >
      <p className={styles.context}>
        {machineLabel} · {targetLabel}
      </p>
      {notice && <p className={styles.notice}>{notice}</p>}
      <div className={styles.layout}>
        <div className={styles.browse}>
          <Input
            allowClear
            aria-label={t.search_placeholder}
            className={styles.search}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={(e) => {
              // the input method's Enter and Escape belong to the composition; Enter never applies
              if (e.nativeEvent.isComposing) {
                e.stopPropagation();

                return;
              }

              if (e.key === 'Enter') e.preventDefault();

              // down into the list: the chosen row, or the first one that can be chosen
              if (e.key === 'ArrowDown') {
                const list = listRef.current;
                const target =
                  list?.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
                  list?.querySelector<HTMLInputElement>('input[type="radio"]:not(:disabled)');

                if (target) {
                  e.preventDefault();
                  target.focus();
                }
              }
            }}
            placeholder={t.search_placeholder}
            prefix={<SearchOutlined aria-hidden />}
            ref={searchRef}
            value={query}
          />
          <div className={styles.list} ref={listRef}>
            {isCatalogueUnavailable && <p className={styles.message}>{t.material_list_unavailable}</p>}
            {blockMessage && <p className={styles.message}>{blockMessage}</p>}
            {renderList()}
          </div>
        </div>
        <div className={styles.preview}>
          {renderPreview()}
          <p className={styles.note}>{t.thickness_missing}</p>
        </div>
      </div>
      <div aria-live="polite" className={styles['visually-hidden']} role="status">
        {getStatus()}
      </div>
    </Modal>
  );
};

export default MaterialPicker;
