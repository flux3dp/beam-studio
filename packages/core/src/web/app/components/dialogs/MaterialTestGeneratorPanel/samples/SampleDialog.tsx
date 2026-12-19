import React, { useEffect, useRef, useState } from 'react';

import type { InputRef } from 'antd';
import { Alert, Button, Input, theme, Typography } from 'antd';
import { createPortal } from 'react-dom';
import { sprintf } from 'sprintf-js';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import { formatReviewValue, getReviewRows } from '@core/app/components/beambox/RightPanel/MaterialPicker/review';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { presetNames } from '@core/app/constants/presetNames';
import { dpiValueMap } from '@core/app/constants/resolutions';
import { getStorage } from '@core/app/stores/storageStore';
import { useHistoryStore } from '@core/app/svgedit/history/historyStore';
import DraggableModal from '@core/app/widgets/DraggableModal';
import useNewShortcutsScope from '@core/helpers/hooks/useNewShortcutsScope';
import { getPresetName } from '@core/helpers/presets/preset-helper';
import useI18n from '@core/helpers/useI18n';

import { applySample } from './apply';
import type { SavedSample } from './library';
import { readLibrary, saveSample, stillSaved, validName } from './library';
import { setSampleDialogOpen } from './openState';
import styles from './SampleDialog.module.scss';
import SampleTable from './SampleTable';
import type { SampleGrid } from './session';
import { targetFor } from './session';

const SampleUndo = ({ canUndo, label, undo }: { canUndo: () => boolean; label: string; undo: () => void }) => {
  const available = useHistoryStore(canUndo);

  return available ? (
    <Button onClick={undo} type="link">
      {label}
    </Button>
  ) : null;
};

interface SampleDialogProps {
  grid: SampleGrid;
  onClose: () => void;
}

const SampleDialog = ({ grid, onClose }: SampleDialogProps) => {
  const lang = useI18n();
  const { material_test_generator: generator, test_grid_reuse: t } = lang;
  const browser = lang.beambox.material_browser;
  const { token } = theme.useToken();
  const { cells, dpi, operation, width } = grid;
  const [library, setLibrary] = useState(readLibrary);
  const [selected, setSelected] = useState<null | number>(null);
  const [draft, setDraft] = useState('');
  const savedCells = useRef(new Map<SampleGrid['cells'][number], SavedSample>());
  const [saved, setSaved] = useState<null | SavedSample>(null);
  const [error, setError] = useState<keyof typeof t | null>(() => (grid.isCurrent() ? null : 'stale'));
  const [collapsed, setCollapsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<InputRef>(null);
  const submitting = useRef(false);
  const prefix = 'beamo · ' + generator[operation];
  const name = prefix + ' · ' + draft.trim();
  const cell = selected === null ? null : cells[selected];
  const target = saved && targetFor(grid, saved.values);
  const currentName = target?.preset?.trim();
  const presetName =
    currentName && Object.hasOwn(presetNames, currentName)
      ? getPresetName(currentName, getStorage('isInch') ? 'inches' : 'mm')
      : currentName || lang.beambox.right_panel.laser_panel.custom_preset;
  const context = { diode: 0, dpi, module: LayerModule.LASER_UNIVERSAL, name: '' };
  // Axes and values must match the physical labels, which are always in metric units.
  const rows = cell ? getReviewRows(cell.values, [context], { isInch: false, lang }) : [];
  const destination =
    library?.key === 'materials' ? browser.catalog.materials.my_materials : lang.material_picker.my_presets;
  const stale = error === 'stale';

  useNewShortcutsScope();

  useEffect(() => {
    setSampleDialogOpen(true);

    return () => setSampleDialogOpen(false);
  }, []);

  const select = (index: number) => {
    if (submitting.current) return;

    if (!grid.isCurrent()) {
      setError('stale');

      return;
    }

    if (index === selected) return;

    if (saved) setDraft('');

    const previous = savedCells.current.get(cells[index]);

    setSaved(previous && stillSaved(previous) ? previous : null);
    setSelected(index);
    setError(null);
  };

  const save = async () => {
    if (!cell || saved || submitting.current) return;

    if (!validName(draft)) {
      setError('invalid_name');
      input.current?.select();

      return;
    }

    submitting.current = true;
    setBusy(true);

    const result = await saveSample(library, grid, cell.values, name);

    submitting.current = false;
    setBusy(false);
    // The next cell must compare against the library including our own successful write.
    setLibrary(readLibrary());

    if (typeof result === 'string') {
      setError(result);

      if (result === 'conflict') setTimeout(() => input.current?.select());

      return;
    }

    setError(null);
    savedCells.current.set(cell, result);
    setSaved(result);
  };

  const apply = () => {
    if (!saved || !target || submitting.current) return;

    const result = applySample(grid, saved);

    if (typeof result === 'string') {
      setError(result);

      return;
    }

    onClose();
    MessageCaller.openMessage({
      content: (
        <>
          {sprintf(t.updated, result.name)}
          <SampleUndo canUndo={result.canUndo} label={lang.global.editing.undo} undo={result.undo} />
        </>
      ),
      duration: 8,
      level: MessageLevel.SUCCESS,
    });
  };

  const rect = collapsed && cell ? cell.rect.getBoundingClientRect() : null;
  const nameError = error === 'conflict' || error === 'invalid_name';

  return (
    <DraggableModal
      closable={!busy}
      defaultPosition={{ x: -16, y: 16 }}
      footer={
        collapsed ? null : (
          <div className={styles.footer}>
            {saved && target && !stale && !error && (
              <Button data-testid="apply-sample" key="apply" onClick={apply} type="primary">
                {sprintf(t.apply, target.name)}
              </Button>
            )}
            <Button disabled={busy} key="close" onClick={onClose}>
              {saved || stale ? t.done : lang.global.cancel}
            </Button>
            {!saved && !stale && (
              <Button
                data-testid="save-sample"
                disabled={!cell || !draft.trim()}
                key="save"
                loading={busy}
                onClick={save}
                type="primary"
              >
                {t.save}
              </Button>
            )}
          </div>
        )
      }
      keyboard={!busy}
      maskClosable={false}
      onCancel={() => !busy && onClose()}
      open
      scrollableContent
      title={t.compare}
      width={collapsed ? 260 : 800}
      wrapClassName={collapsed ? undefined : styles.expanded}
      xRef="right"
      yRef="top"
    >
      <div className={styles.context}>
        {!collapsed && (
          <strong>
            {t.source} · {prefix} · {dpiValueMap[dpi]} DPI
          </strong>
        )}
        {!stale && (
          <Button
            aria-expanded={!collapsed}
            disabled={busy}
            onClick={() => {
              const current = grid.isCurrent();

              if (!current) setError('stale');

              setCollapsed(!collapsed && current);
            }}
            type="link"
          >
            {collapsed ? generator.back_to_settings : generator.view_canvas}
          </Button>
        )}
      </div>
      {rect &&
        createPortal(
          <div
            aria-hidden
            className={styles.marker}
            style={{ height: rect.height, left: rect.left, top: rect.top, width: rect.width }}
          />,
          document.body,
        )}
      <div hidden={collapsed}>
        {error && <Alert message={t[error]} role="alert" showIcon type="error" />}
        {!stale && (
          <div
            className={styles.layout}
            style={{ '--sample-background': token.colorBgElevated } as React.CSSProperties}
          >
            <SampleTable grid={grid} onSelect={select} selected={selected} />
            <section>
              {selected === null ? (
                <Typography.Paragraph>{t.hint}</Typography.Paragraph>
              ) : (
                <>
                  <strong aria-live="polite">
                    {sprintf(t.coordinates, { column: (selected % width) + 1, row: Math.floor(selected / width) + 1 })}
                  </strong>
                  {target && <div>{sprintf(t.entire_layer, target.name)}</div>}
                  <dl className={styles.values}>
                    {rows.map(({ key, label, value }) => (
                      <div data-key={key} key={key}>
                        <dt>{label}</dt>
                        <dd>
                          {target && target.values[key] !== saved!.values[key] && (
                            <Typography.Text type="secondary">
                              {formatReviewValue(key, target.values[key], false, lang)} →{' '}
                            </Typography.Text>
                          )}
                          {value}
                        </dd>
                      </div>
                    ))}
                    {target && (
                      <div>
                        <dt>{lang.beambox.right_panel.laser_panel.presets}</dt>
                        <dd>
                          {presetName} → {saved!.name}
                        </dd>
                      </div>
                    )}
                  </dl>
                </>
              )}
              {saved ? (
                <>
                  {error !== 'preset_changed' && (
                    <Alert message={sprintf(t.saved, destination)} role="status" showIcon type="success" />
                  )}
                  {!target && !error && <p>{grid.target ? t.target_changed : t.no_target}</p>}
                  {!target && <strong>{saved.name}</strong>}
                </>
              ) : (
                <>
                  <label>
                    {browser.add_from_layer.preset_name}
                    <Input
                      aria-invalid={nameError}
                      data-testid="sample-name"
                      disabled={!cell || busy}
                      onChange={(event) => {
                        setDraft(event.target.value);

                        if (nameError) setError(null);
                      }}
                      ref={input}
                      status={nameError ? 'error' : undefined}
                      value={draft}
                    />
                  </label>
                  {draft.trim() && (
                    <div>
                      {destination} / {name}
                    </div>
                  )}
                  {library?.key === 'presets' && <Typography.Text type="secondary">{t.legacy_hint}</Typography.Text>}
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </DraggableModal>
  );
};

export default SampleDialog;
