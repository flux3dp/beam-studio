import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

import { LeftOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons';
import type { InputRef } from 'antd';
import { Button, Input, Modal, Radio } from 'antd';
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
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { getPresetsList, usePresetList } from '@core/helpers/presets/preset-helper';
import useI18n from '@core/helpers/useI18n';

import { applyMaterialPreset } from './applyMaterialPreset';
import { guidedPresetKeys } from './catalogue';
import type { MaterialGroup, MaterialVariant, PickerEntry, PresetIdentity } from './materialIndex';
import {
  buildMaterialIndex,
  findPresetByIdentity,
  getIdentityValue,
  isSameIdentity,
  searchMaterialIndex,
  searchPresetList,
} from './materialIndex';
import styles from './MaterialPicker.module.scss';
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

type View =
  | { from: 'list' | 'materials'; identity: PresetIdentity; name: 'named' }
  | { groupId: string; name: 'material' }
  | { name: 'list' }
  | { name: 'materials' };

const guidedKeySet = new Set(guidedPresetKeys);

/** In the object modal the parent's draft (dpi, module, diode) decides the values, not the layer. */
const getStaged = (type: MaterialPickerProps['type']): StagedValues | undefined => {
  if (type !== 'modal') return undefined;

  const { diode, dpi, module } = useConfigPanelStore.getState();

  return { diode: diode.value, dpi: dpi.value, module: module.value };
};

const getListModule = (context: PickerContext) =>
  context.module ?? useConfigPanelStore.getState().module.value ?? LayerModule.LASER_UNIVERSAL;

/**
 * Choose material (docs/prd/material-picker.md): material → thickness and process → settings to
 * apply, or a named review for My presets and the Preset list. Browsing reads only; Apply writes
 * once, after checking the selection, document and preset list are still what was reviewed.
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
      return {
        index: buildMaterialIndex(presetList, { guidedKeys: guidedKeySet, isInch, lang }),
        isCatalogueUnavailable: false,
      };
    } catch (error) {
      console.error('Failed to build the material index', error);

      return {
        index: buildMaterialIndex(presetList, { guidedKeys: new Set(), isInch, lang }),
        isCatalogueUnavailable: true,
      };
    }
  }, [presetList, isInch, lang]);

  const [view, setView] = useState<View>({ name: 'materials' });
  const [query, setQuery] = useState('');
  const [listQuery, setListQuery] = useState('');
  const [selectedId, setSelectedId] = useState<null | string>(null);
  const [notice, setNotice] = useState<null | string>(null);
  const searchRef = useRef<InputRef>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef({ presetList, signature: context.signature });
  // where each step was entered from, to return focus and scroll position on Back
  const returnStack = useRef<Array<{ id: string; scrollTop: number }>>([]);
  const pendingFocus = useRef<null | { id: string; scrollTop: number }>(null);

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

  const resetToStart = (message: string) => {
    returnStack.current = [];
    pendingFocus.current = null;
    setView({ name: 'materials' });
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
    const focusTarget = pendingFocus.current;

    pendingFocus.current = null;

    if (focusTarget) {
      if (bodyRef.current) bodyRef.current.scrollTop = focusTarget.scrollTop;

      const selector = `[data-entry-id="${focusTarget.id}"]`;

      (
        bodyRef.current?.querySelector<HTMLElement>(selector) ?? footerRef.current?.querySelector<HTMLElement>(selector)
      )?.focus();

      return;
    }

    if (view.name === 'material') {
      const radios = bodyRef.current;

      (
        radios?.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
        radios?.querySelector<HTMLInputElement>('input[type="radio"]:not(:disabled)')
      )?.focus();
    } else if (view.name === 'materials' || view.name === 'list') {
      searchRef.current?.focus();
    }
  }, [view]);

  const navigate = (next: View, fromId: string) => {
    returnStack.current.push({ id: fromId, scrollTop: bodyRef.current?.scrollTop ?? 0 });
    setNotice(null);
    setView(next);
  };

  const goBack = () => {
    pendingFocus.current = returnStack.current.pop() ?? null;
    setNotice(null);
    setView(view.name === 'named' && view.from === 'list' ? { name: 'list' } : { name: 'materials' });
  };

  const openGroup = (group: MaterialGroup) => {
    const current =
      configName.hasMultiValue || !configName.value
        ? undefined
        : group.variants.find((v) => isSameIdentity(v.identity, { key: configName.value, kind: 'builtin' }));
    const only = group.variants.length === 1 ? group.variants[0] : undefined;
    const initial = [current, only].find((v) => v && !getReason(v));

    setSelectedId(initial?.id ?? null);
    navigate({ groupId: group.id, name: 'material' }, `group-${group.id}`);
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

    const result = applyMaterialPreset(
      live.targets.map(({ name }) => name),
      preset!,
    );

    if (result === 'failed') {
      resetToStart(t.apply_failed);

      return;
    }

    onClose(result);
  };

  const applyLabel =
    type === 'modal'
      ? t.use_these_settings
      : context.targets.length > 1
        ? sprintf(t.apply_to_layers, { count: context.targets.length })
        : t.apply_to_layer;
  const machineLabel = getMachineLabel(context.workarea, context.module);
  const targetLabel =
    context.targets.length === 1 ? context.targets[0].name : sprintf(t.layer_count, { count: context.targets.length });

  /** One result row: a button that opens the next step, or stays put and says why it cannot */
  const renderRow = (entryId: string, label: React.ReactNode, onOpen: () => void, reason: null | string) => {
    const reasonId = `${baseId}-${entryId}-reason`;

    return (
      <li key={entryId}>
        <button
          aria-describedby={reason ? reasonId : undefined}
          aria-disabled={reason ? true : undefined}
          className={classNames(styles.row, { [styles.disabled]: reason })}
          data-entry-id={entryId}
          onClick={() => {
            if (!reason) onOpen();
          }}
          type="button"
        >
          <span className={styles['row-label']}>{label}</span>
          {!reason && <RightOutlined aria-hidden className={styles.chevron} />}
        </button>
        {reason && (
          <div className={styles.reason} id={reasonId}>
            {reason}
          </div>
        )}
      </li>
    );
  };

  const renderEntry = (entry: PickerEntry, onOpen: () => void) =>
    renderRow(entry.id, entry.label, onOpen, blockMessage ?? getReason(entry));

  const renderSearch = (value: string, onChange: (value: string) => void) => (
    <Input
      allowClear
      aria-label={t.search_placeholder}
      className={styles.search}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        // the input method's Enter and Escape belong to the composition; Enter never applies
        if (e.nativeEvent.isComposing) e.stopPropagation();

        if (e.key === 'Enter') e.preventDefault();
      }}
      placeholder={t.search_placeholder}
      prefix={<SearchOutlined aria-hidden />}
      ref={searchRef}
      value={value}
    />
  );

  const renderMaterials = () => {
    const result = searchMaterialIndex(index, query);

    return (
      <>
        {renderSearch(query, setQuery)}
        {isCatalogueUnavailable && <p className={styles.message}>{t.material_list_unavailable}</p>}
        {blockMessage && <p className={styles.message}>{blockMessage}</p>}
        {result.count === 0 && query.trim() ? (
          <div className={styles.empty}>
            <p className={styles.message}>{t.no_matches}</p>
            <div className={styles['empty-actions']}>
              <Button data-entry-id="clear-search" onClick={() => setQuery('')}>
                {t.clear_search}
              </Button>
              {showGenerator && (
                <Button onClick={() => onClose('generator')}>{lang.generators.material_test_generator}</Button>
              )}
            </div>
          </div>
        ) : (
          <>
            {result.custom.length > 0 && (
              <section aria-labelledby={`${baseId}-custom`}>
                <h3 className={styles['section-title']} id={`${baseId}-custom`}>
                  {t.my_presets}
                </h3>
                <ul className={styles.rows}>
                  {result.custom.map((entry) =>
                    renderEntry(entry, () =>
                      navigate({ from: 'materials', identity: entry.identity, name: 'named' }, entry.id),
                    ),
                  )}
                </ul>
              </section>
            )}
            {result.materials.length > 0 && (
              <section aria-labelledby={`${baseId}-materials`}>
                <h3 className={styles['section-title']} id={`${baseId}-materials`}>
                  {t.materials}
                </h3>
                <ul className={styles.rows}>
                  {result.materials.map((group) =>
                    renderRow(`group-${group.id}`, group.label, () => openGroup(group), blockMessage),
                  )}
                </ul>
              </section>
            )}
            {result.count === 0 && !isCatalogueUnavailable && <p className={styles.message}>{t.no_materials}</p>}
          </>
        )}
      </>
    );
  };

  const renderMaterial = (groupId: string) => {
    const group = searchMaterialIndex(index, query).materials.find(({ id }) => id === groupId);

    if (!group) return null;

    const selected = group.variants.find(({ id }) => id === selectedId);
    const selectedReason = selected ? getReason(selected) : null;
    const choicesId = `${baseId}-choices`;

    return (
      <div className={styles.detail}>
        <section aria-labelledby={choicesId} className={styles.choices}>
          <h3 className={styles['section-title']} id={choicesId}>
            {t.thickness_and_process}
          </h3>
          <div aria-labelledby={choicesId} role="radiogroup">
            <Radio.Group
              className={styles.variants}
              name={`${baseId}-variant`}
              onChange={(e) => setSelectedId(e.target.value)}
              value={selectedId}
            >
              {group.variants.map((variant: MaterialVariant) => {
                const reason = blockMessage ?? getReason(variant);

                return (
                  <Radio className={styles.variant} disabled={!!reason} key={variant.id} value={variant.id}>
                    <span className={styles['variant-label']}>
                      {[variant.thicknessLabel, variant.processLabel].filter(Boolean).join(' · ')}
                    </span>
                    {reason && <span className={styles.reason}>{reason}</span>}
                  </Radio>
                );
              })}
            </Radio.Group>
          </div>
          <p className={styles.note}>{t.thickness_missing}</p>
        </section>
        {selected && !selectedReason && (
          <ReviewTable rows={getReviewRows(selected.preset, context.targets, { isInch, lang })} />
        )}
      </div>
    );
  };

  const getNamedEntry = (identity: PresetIdentity) =>
    index.all.find((entry) => isSameIdentity(entry.identity, identity));

  const renderNamed = (identity: PresetIdentity) => {
    const entry = getNamedEntry(identity);

    if (!entry) return null;

    const reason = blockMessage ?? getReason(entry);

    return (
      <div className={styles.named}>
        {/* a custom name can look like an official material: its source stays in sight */}
        <p className={styles.source}>{identity.kind === 'custom' ? t.my_presets : t.preset_list}</p>
        {reason ? (
          <p className={styles.reason}>{reason}</p>
        ) : (
          <ReviewTable rows={getReviewRows(entry.preset, context.targets, { isInch, lang })} />
        )}
      </div>
    );
  };

  const renderList = () => {
    const entries = searchPresetList(index, listQuery);
    const custom = entries.filter(({ identity }) => identity.kind === 'custom');
    const builtin = entries.filter(({ identity }) => identity.kind === 'builtin');
    const open = (entry: PickerEntry) => navigate({ from: 'list', identity: entry.identity, name: 'named' }, entry.id);

    return (
      <>
        {renderSearch(listQuery, setListQuery)}
        {entries.length === 0 && (
          <div className={styles.empty}>
            <p className={styles.message}>{t.no_matches}</p>
            <Button onClick={() => setListQuery('')}>{t.clear_search}</Button>
          </div>
        )}
        {custom.length > 0 && (
          <section aria-labelledby={`${baseId}-list-custom`}>
            <h3 className={styles['section-title']} id={`${baseId}-list-custom`}>
              {t.my_presets}
            </h3>
            <ul className={styles.rows}>{custom.map((entry) => renderEntry(entry, () => open(entry)))}</ul>
          </section>
        )}
        {builtin.length > 0 && (
          <section aria-labelledby={`${baseId}-list-builtin`}>
            <h3 className={styles['section-title']} id={`${baseId}-list-builtin`}>
              {t.materials}
            </h3>
            <ul className={styles.rows}>{builtin.map((entry) => renderEntry(entry, () => open(entry)))}</ul>
          </section>
        )}
      </>
    );
  };

  const getTitle = (): string => {
    if (view.name === 'material') return index.materials.find(({ id }) => id === view.groupId)?.label ?? '';

    if (view.name === 'named') return getNamedEntry(view.identity)?.label ?? '';

    if (view.name === 'list') return t.preset_list;

    return t.choose_material;
  };

  const getApplyIdentity = (): null | PresetIdentity => {
    if (blockMessage) return null;

    if (view.name === 'material') {
      const variant = searchMaterialIndex(index, query)
        .materials.find(({ id }) => id === view.groupId)
        ?.variants.find(({ id }) => id === selectedId);

      return variant && !getReason(variant) ? variant.identity : null;
    }

    if (view.name === 'named') {
      const entry = getNamedEntry(view.identity);

      return entry && !getReason(entry) ? entry.identity : null;
    }

    return null;
  };

  const getStatus = (): string => {
    if (notice) return notice;

    if (blockMessage) return blockMessage;

    if (view.name === 'materials' && query.trim()) {
      const { count } = searchMaterialIndex(index, query);

      return count === 1 ? t.result_count_one : sprintf(t.result_count, { count });
    }

    if (view.name === 'list' && listQuery.trim()) {
      const count = searchPresetList(index, listQuery).length;

      return count === 1 ? t.result_count_one : sprintf(t.result_count, { count });
    }

    if (view.name === 'material') {
      const variant = index.materials
        .find(({ id }) => id === view.groupId)
        ?.variants.find(({ id }) => id === selectedId);

      return variant
        ? [variant.materialLabel, variant.thicknessLabel, variant.processLabel].filter(Boolean).join(' · ')
        : '';
    }

    return '';
  };

  const applyIdentity = getApplyIdentity();
  const isReview = view.name === 'material' || view.name === 'named';

  return (
    <Modal
      centered
      className={styles.modal}
      footer={
        <div className={styles.footer} ref={footerRef}>
          {view.name === 'materials' && (
            <Button data-entry-id="preset-list" onClick={() => navigate({ name: 'list' }, 'preset-list')}>
              {t.preset_list}
            </Button>
          )}
          {isReview && (
            <>
              <Button onClick={() => onClose('cancelled')}>{lang.alert.cancel}</Button>
              <Button
                disabled={!applyIdentity}
                onClick={() => applyIdentity && handleApply(applyIdentity)}
                type="primary"
              >
                {applyLabel}
              </Button>
            </>
          )}
        </div>
      }
      onCancel={() => onClose('cancelled')}
      open
      title={
        <div className={styles.header}>
          {view.name !== 'materials' && (
            <Button
              aria-label={lang.material_picker.back}
              className={styles.back}
              icon={<LeftOutlined />}
              onClick={goBack}
              type="text"
            />
          )}
          <span className={styles.title}>{getTitle()}</span>
        </div>
      }
      width={720}
    >
      <p className={styles.context}>
        {machineLabel} · {targetLabel}
      </p>
      {notice && <p className={styles.notice}>{notice}</p>}
      <div className={styles.body} ref={bodyRef}>
        {view.name === 'materials' && renderMaterials()}
        {view.name === 'material' && renderMaterial(view.groupId)}
        {view.name === 'named' && renderNamed(view.identity)}
        {view.name === 'list' && renderList()}
      </div>
      <div aria-live="polite" className={styles['visually-hidden']} role="status">
        {getStatus()}
      </div>
    </Modal>
  );
};

export default MaterialPicker;
