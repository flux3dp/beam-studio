import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import { DownloadOutlined, PlusCircleFilled, UploadOutlined } from '@ant-design/icons';
import { Button, Dropdown, Modal } from 'antd';
import classNames from 'classnames';

import alertCaller from '@core/app/actions/alert-caller';
import { modelsWithModules, promarkModels } from '@core/app/actions/beambox/constant';
import dialogCaller from '@core/app/actions/dialog-caller';
import { addDialogComponent, isIdExist, popDialogById } from '@core/app/actions/dialog-controller';
import alertConstants from '@core/app/constants/alert-constants';
import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import { laserModules, LayerModule, printingModules } from '@core/app/constants/layer-module/layer-modules';
import presets from '@core/app/constants/presets';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import ConfigPanelIcons from '@core/app/icons/config-panel/ConfigPanelIcons';
import { useStorageStore } from '@core/app/stores/storageStore';
import Select from '@core/app/widgets/AntdSelect';
import useWorkarea from '@core/helpers/hooks/useWorkarea';
import {
  baseConfig,
  getDefaultConfig,
  moduleBaseConfig,
  postPresetChange,
} from '@core/helpers/layer/layer-config-helper';
import {
  getDefaultModule,
  getModulesTranslations,
  getPrintingModule,
} from '@core/helpers/layer-module/layer-module-helper';
import {
  exportPresets,
  getAllPresets,
  getDefaultPreset,
  getPresetModel,
  importPresets,
  modelHasPreset,
  resetPresetList,
  savePresetList,
} from '@core/helpers/presets/preset-helper';
import useI18n from '@core/helpers/useI18n';
import type { ConfigKey, ConfigKeyTypeMap, Preset } from '@core/interfaces/ILayerConfig';

import BeamGoPresetInputs from '../beamgo/PresetInputs';

import Footer from './Footer';
import LaserInputs from './LaserInputs';
import PresetList from './PresetList';
import styles from './PresetsManagementPanel.module.scss';
import PrintingInputs from './PrintingInputs';
import PromarkInputs from './PromarkInputs';

const Filter = {
  ALL: '0',
  LASER: '1',
  PRINT: '2',
} as const;

// the only built-in that needs the diode add-on; a custom copy could not carry that requirement
const DIODE_PRESET_KEY = 'stainless_steel_bw_engraving_diode';

// key order and an absent vs undefined key do not matter, so a reverted edit compares equal
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
    );
  }

  return value;
};

/** an independent copy of a whole catalogue for the unsaved-changes check; an unset eye is shown */
const serializeCatalogue = (list: Preset[]): string =>
  JSON.stringify(list.map(({ hide, ...rest }) => canonical({ ...rest, hide: Boolean(hide) })));

interface Props {
  currentModule: LayerModuleType;
  initPreset?: string;
  onClose: () => void;
}

const PresetsManagementPanel = ({ currentModule, initPreset, onClose }: Props): React.JSX.Element => {
  const lang = useI18n();
  const tLaserPanel = lang.beambox.right_panel.laser_panel;
  const t = tLaserPanel.preset_management;
  const workarea = useWorkarea();
  const workareaObj = useMemo(() => getWorkarea(workarea), [workarea]);
  const hasModule = useMemo(() => modelsWithModules.has(workarea), [workarea]);
  const isPromark = useMemo(() => promarkModels.has(workarea), [workarea]);
  const [filter, setFilter] = useState<(typeof Filter)[keyof typeof Filter]>(hasModule ? Filter.ALL : Filter.LASER);
  const listRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const focusFirstFieldRef = useRef(false);
  const readOnlyTextId = useId();
  const isInch = useStorageStore((state) => state.isInch);
  const lengthUnit = useMemo(() => (isInch ? 'in' : 'mm'), [isInch]);
  const moduleTranslations = useMemo(() => getModulesTranslations(), []);
  // a copy, so toggling the eye in the draft does not reach the stored list before Save and Exit
  const [editingPresets, setEditingPresets] = useState(() => structuredClone(getAllPresets()));
  // the last committed catalogue: on open and after an Import
  const [committedCatalogue, setCommittedCatalogue] = useState(() => serializeCatalogue(getAllPresets()));
  const [editingValues, setEditingValues] = useState<Record<string, Preset>>({});
  const displayList = useMemo(
    () =>
      editingPresets.filter((c) => {
        if (!c.isDefault) {
          if (filter === Filter.ALL) {
            return true;
          }

          return c.module !== undefined && printingModules.has(c.module)
            ? filter === Filter.PRINT
            : filter === Filter.LASER;
        }

        const hasPreset = modelHasPreset(workarea, c.key!);

        if (!hasPreset) {
          return false;
        }

        if (filter === Filter.ALL || !hasModule) {
          return true;
        }

        const isPrintingPreset = Boolean(getDefaultPreset(c.key!, workarea, LayerModule.PRINTER));

        return isPrintingPreset ? filter === Filter.PRINT : filter === Filter.LASER;
      }),
    [workarea, hasModule, editingPresets, filter],
  );
  const [selection, setSelectedPreset] = useState<null | Preset>(
    initPreset
      ? (displayList.find((p) => initPreset === p.name || initPreset === p.key) ?? displayList[0])
      : displayList[0],
  );

  // Filtering and importing may replace the list. Derive the current detail
  // from visible rows so actions cannot target a hidden or unrelated preset.
  const selectedPreset = useMemo(
    () => (selection && displayList.includes(selection) ? selection : (displayList[0] ?? null)),
    [selection, displayList],
  );

  useEffect(() => {
    if (!selectedPreset || !listRef.current) {
      return;
    }

    const { isDefault, key, name } = selectedPreset;
    const item = listRef.current.querySelector(`[data-key="${isDefault ? key : name?.replaceAll('"', '\\"')}"]`);

    if (!item) {
      return;
    }

    const { clientHeight: listHeight, offsetTop, scrollTop } = listRef.current;
    const { clientHeight: itemHeight, offsetTop: itemTop } = item as HTMLElement;
    const listTop = offsetTop + scrollTop;
    const itemBottom = itemTop + itemHeight;
    const listBottom = listTop + listHeight;

    if (itemBottom < listTop || itemTop > listBottom) {
      item?.scrollIntoView({ behavior: 'auto' });
    }
  }, [selectedPreset]);

  // after a duplicate, move focus to the copy's first editable field once it has rendered
  useEffect(() => {
    if (!focusFirstFieldRef.current) return undefined;

    focusFirstFieldRef.current = false;

    // a timeout, so the closing name prompt does not take the focus back
    const timeout = setTimeout(() => {
      fieldsRef.current
        ?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled]), [tabindex="0"]')
        ?.focus();
    });

    return () => clearTimeout(timeout);
  }, [selectedPreset]);

  const availableModules = useMemo(() => {
    if (selectedPreset?.isDefault && hasModule) {
      return Object.keys(presets[selectedPreset.key!]?.[workarea] || {}).map((m) => Number.parseInt(m, 10));
    }

    return [];
  }, [workarea, hasModule, selectedPreset]);
  const [selectedModule, setSelectedModule] = useState(currentModule);

  useEffect(() => {
    if (availableModules.length > 0) {
      setSelectedModule((cur) => {
        if (availableModules.includes(cur)) {
          return cur;
        }

        return availableModules[0] as LayerModuleType;
      });
    } else if (selectedPreset?.module) {
      setSelectedModule(selectedPreset.module);
    }
  }, [availableModules, selectedPreset]);

  const displayPreset = useMemo(() => {
    if (!selectedPreset) {
      return { isDefault: true, name: '' };
    }

    if (!selectedPreset.isDefault) {
      return { ...selectedPreset, ...editingValues[selectedPreset.name!] };
    }

    const presetModel = getPresetModel(workarea);
    const keyPresets = presets[selectedPreset.key!]?.[presetModel];

    if (!keyPresets) {
      return selectedPreset;
    }

    if (keyPresets[selectedModule]) {
      return { ...selectedPreset, ...keyPresets[selectedModule] };
    }

    return { ...selectedPreset, ...Object.values(keyPresets)[0] };
  }, [workarea, selectedPreset, selectedModule, editingValues]);

  const handleChange = <T extends ConfigKey>(key: T, value: ConfigKeyTypeMap[T] | null) => {
    if (value === null) return;

    const { isDefault, name } = selectedPreset as any;

    if (isDefault) {
      return;
    }

    // a functional update, so the inputs that write two keys at once (UV power and frequency) do
    // not lose the first one
    setEditingValues((current) => {
      const editing: Preset = { ...current[name] };
      const origValue = selectedPreset?.[key];

      if (origValue === value) delete editing[key];
      else editing[key] = value;

      const next = { ...current };

      if (Object.keys(editing).length === 0) delete next[name];
      else next[name] = editing;

      return next;
    });
  };

  const toggleHidePreset = (preset: Preset) => {
    preset.hide = !preset.hide;
    setEditingPresets([...editingPresets]);
  };
  const isPrinting = useMemo(() => printingModules.has(displayPreset.module!), [displayPreset]);

  const handleDelete = () => {
    if (!selectedPreset || selectedPreset?.isDefault) {
      return;
    }

    const displayIdx = displayList.findIndex((p) => p === selectedPreset);
    const newPresets = editingPresets.filter((p) => p !== selectedPreset);

    setSelectedPreset(displayList[displayIdx === 0 ? 1 : displayIdx - 1]);
    setEditingPresets(newPresets);
    setEditingValues((current) => {
      const name = selectedPreset.name;

      if (!name || !Object.hasOwn(current, name)) return current;

      const next = { ...current };

      delete next[name];

      return next;
    });
  };

  const getCurrentPresets = useCallback(() => {
    const res = [...editingPresets];

    for (let i = 0; i < res.length; i += 1) {
      const { isDefault, name } = editingPresets[i];

      if (editingValues[name!] && !isDefault) {
        res[i] = { ...editingPresets[i], ...editingValues[name!] };
      } else {
        res[i] = { ...editingPresets[i] };
      }
    }

    return res;
  }, [editingPresets, editingValues]);

  const handleSave = useCallback(() => {
    savePresetList(getCurrentPresets());
    postPresetChange();
    onClose();
  }, [getCurrentPresets, onClose]);

  const handleImport = useCallback(async () => {
    const res = await importPresets();

    if (res) {
      const newPresets = structuredClone(getAllPresets());

      // Import has stored the list: it is the new baseline and replaces any draft values
      setCommittedCatalogue(serializeCatalogue(newPresets));
      setEditingValues({});
      setEditingPresets(newPresets);
      setSelectedPreset(null);
    }
  }, []);

  // Cancel, the close button, Esc and the backdrop: ask before dropping unsaved changes
  const requestClose = useCallback(() => {
    if (serializeCatalogue(getCurrentPresets()) === committedCatalogue) {
      onClose();

      return;
    }

    alertCaller.popUp({
      buttonLabels: [lang.image_edit_panel.discard, lang.image_edit_panel.keep_editing],
      callbacks: [onClose, () => {}],
      id: 'presets-management-discard',
      message: t.discard_confirm,
      // Esc keeps editing
      onClose: () => {},
      primaryButtonIndex: 1,
    });
  }, [committedCatalogue, getCurrentPresets, lang, onClose, t]);

  const handleExport = useCallback(() => {
    exportPresets(getCurrentPresets());
  }, [getCurrentPresets]);

  const handleReset = useCallback(() => {
    alertCaller.popUp({
      buttonType: alertConstants.CONFIRM_CANCEL,
      message: t.sure_to_reset,
      onConfirm: () => {
        resetPresetList();
        postPresetChange();
        onClose();
      },
      type: alertConstants.WARNING,
    });
  }, [t, onClose]);

  const askPresetName = (message?: string) =>
    new Promise<string>((resolve) => {
      dialogCaller.promptDialog({
        caption: t.new_preset_name,
        message,
        onCancel: () => resolve(''),
        onYes: (value) => {
          const trimmed = value?.trim() ?? '';

          if (!trimmed) return false;

          if (editingPresets.some((p) => p.name === trimmed || p.key === trimmed)) {
            alertCaller.popUpError({ message: tLaserPanel.existing_name });

            return false;
          }

          resolve(trimmed);

          return true;
        },
      });
    });

  const handleAddPreset = async () => {
    let presetModule: LayerModuleType | null = LayerModule.LASER_UNIVERSAL;

    if (hasModule) {
      const defaultModule = getDefaultModule(workarea);
      const printingModule = getPrintingModule(workarea);

      if (!printingModule) {
        presetModule = LayerModule.LASER_UNIVERSAL;
      } else if (!laserModules.has(defaultModule)) {
        presetModule = defaultModule;
      }

      presetModule = await dialogCaller.showRadioSelectDialog({
        id: 'import-module',
        options: [
          { label: t.laser, value: LayerModule.LASER_UNIVERSAL },
          { label: t.print, value: printingModule },
        ],
        title: lang.beambox.popup.select_import_module,
      });

      if (!presetModule) return;
    }

    const name = await askPresetName();

    if (!name) return;

    const newPreset: Preset = {
      ...getDefaultConfig(),
      isDefault: false,
      module: presetModule,
      name,
    };

    // should this use getConfigKeys to filter unneeded keys?
    delete newPreset.printingSpeed;

    if (printingModules.has(presetModule)) {
      newPreset.halftone = moduleBaseConfig[presetModule]?.halftone ?? baseConfig.halftone;
      newPreset.speed = moduleBaseConfig[presetModule]?.printingSpeed ?? baseConfig.printingSpeed;
    }

    if (filter !== Filter.ALL && (filter === Filter.PRINT) !== printingModules.has(presetModule)) {
      setFilter(Filter.ALL);
    }

    setEditingPresets([...editingPresets, newPreset]);
    setSelectedPreset(newPreset);
  };

  const handleDuplicate = async () => {
    if (!selectedPreset?.isDefault) return;

    // the values shown: the built-in for the current model and the module variant picked in the Select
    const source = displayPreset as Preset;
    const name = await askPresetName(source.dpiOverrides ? t.copy_fixed_values : undefined);

    if (!name) return;

    const newPreset: Preset = { ...source, name };

    delete newPreset.dpiOverrides;
    delete newPreset.hide;
    delete newPreset.isDefault;
    delete newPreset.key;

    if (newPreset.module === undefined) {
      // some built-ins (fbm2 printing) carry no module field, only the variant's key says which it is;
      // a custom preset without one counts as laser and would show on every laser layer
      const variantModules = Object.keys(presets[selectedPreset.key!]?.[getPresetModel(workarea)] ?? {}).map(Number);
      const variantModule = variantModules.includes(selectedModule) ? selectedModule : variantModules[0];

      const printingModule = [...printingModules].find((module) => module === variantModule);

      if (printingModule !== undefined) newPreset.module = printingModule;
    }

    setEditingPresets([...editingPresets, newPreset]);
    setSelectedPreset(newPreset);
    focusFirstFieldRef.current = true;

    if (
      filter !== Filter.ALL &&
      (filter === Filter.PRINT) !== (newPreset.module !== undefined && printingModules.has(newPreset.module))
    ) {
      setFilter(Filter.ALL);
    }
  };

  return (
    <Modal
      centered
      footer={<Footer handleReset={handleReset} handleSave={handleSave} onClose={requestClose} />}
      onCancel={requestClose}
      open
      title={t.title}
      wrapClassName={styles['modal-wrap']}
    >
      <div className={styles.container}>
        <PresetList
          displayList={displayList}
          editingValues={editingValues}
          onReorder={setEditingPresets}
          presets={editingPresets}
          ref={listRef}
          selected={selectedPreset!}
          setSelectedPreset={setSelectedPreset}
          toggleHidePreset={toggleHidePreset}
        />
        <div className={styles.controls}>
          <div>
            <button className={styles.add} onClick={handleAddPreset} type="button">
              <PlusCircleFilled className={styles.icon} />
              {t.add_new}
            </button>
          </div>
          <div>
            <button onClick={handleImport} title={t.import} type="button">
              <UploadOutlined className={styles.icon} />
            </button>
            <button onClick={handleExport} title={t.export} type="button">
              <DownloadOutlined className={styles.icon} />
            </button>
            {hasModule && (
              <Dropdown
                menu={{
                  defaultSelectedKeys: [filter],
                  items: [
                    { key: Filter.ALL, label: t.show_all },
                    { key: Filter.LASER, label: t.laser },
                    { key: Filter.PRINT, label: t.print },
                  ],
                  onClick: ({ key }) => setFilter(key as (typeof Filter)[keyof typeof Filter]),
                  selectable: true,
                }}
                trigger={['hover', 'click']}
              >
                <button
                  aria-label={filter === Filter.ALL ? t.show_all : filter === Filter.LASER ? t.laser : t.print}
                  type="button"
                >
                  <ConfigPanelIcons.Filter
                    className={classNames(styles.icon, { [styles.highlight]: filter !== Filter.ALL })}
                  />
                </button>
              </Dropdown>
            )}
          </div>
        </div>
        <div
          aria-describedby={selectedPreset?.isDefault ? readOnlyTextId : undefined}
          className={styles.detail}
          role="group"
        >
          <div className={styles.header}>
            <div className={styles.title}>{selectedPreset?.name}</div>
            {!displayPreset.isDefault && (
              <Button danger data-testid="delete" onClick={handleDelete}>
                {t.delete}
              </Button>
            )}
            {hasModule && displayPreset.isDefault && (
              <Select onChange={setSelectedModule} value={selectedModule}>
                {availableModules.map((m) => (
                  <Select.Option key={m} value={m}>
                    {moduleTranslations[m as keyof typeof moduleTranslations]}
                  </Select.Option>
                ))}
              </Select>
            )}
          </div>
          {selectedPreset?.isDefault && (
            <div className={styles['read-only']}>
              <span id={readOnlyTextId}>{tLaserPanel.do_not_adjust_default_para}</span>
              {selectedPreset.key !== DIODE_PRESET_KEY && (
                <Button data-testid="duplicate" onClick={handleDuplicate}>
                  {t.duplicate_as_custom}
                </Button>
              )}
            </div>
          )}
          <div ref={fieldsRef}>
            {workarea === 'fbg1' ? (
              <BeamGoPresetInputs handleChange={handleChange} preset={displayPreset} />
            ) : isPromark ? (
              <PromarkInputs
                handleChange={handleChange}
                isInch={isInch}
                lengthUnit={lengthUnit}
                maxRepeat={workareaObj.maxRepeat}
                maxSpeed={workareaObj.maxSpeed}
                minSpeed={workareaObj.minSpeed}
                preset={displayPreset}
              />
            ) : isPrinting ? (
              <PrintingInputs
                handleChange={handleChange}
                isInch={isInch}
                lengthUnit={lengthUnit}
                maxSpeed={workareaObj.maxSpeed}
                minSpeed={workareaObj.minSpeed}
                preset={displayPreset}
              />
            ) : (
              <LaserInputs
                handleChange={handleChange}
                isInch={isInch}
                lengthUnit={lengthUnit}
                maxSpeed={workareaObj.maxSpeed}
                minSpeed={workareaObj.minSpeed}
                preset={displayPreset}
              />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export const showPresetsManagementPanel = ({
  currentModule,
  initPreset,
  onClose,
}: {
  currentModule: LayerModuleType;
  initPreset?: string;
  onClose?: () => void;
}): void => {
  if (!isIdExist('presets-management-panel')) {
    addDialogComponent(
      'presets-management-panel',
      <PresetsManagementPanel
        currentModule={currentModule}
        initPreset={initPreset}
        onClose={() => {
          popDialogById('presets-management-panel');
          onClose?.();
        }}
      />,
    );
  }
};

export default PresetsManagementPanel;
