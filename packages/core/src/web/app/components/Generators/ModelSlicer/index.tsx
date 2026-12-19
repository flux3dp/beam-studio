import React, { useMemo, useRef, useState } from 'react';

import { FolderOpenOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Segmented } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import { useIsMobile } from '@core/app/stores/screenStore';

import { SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import { importRecipeBuild } from '../../dialogs/RecipeGenerator/exportToCanvas';
import useWorkareaSize from '../../dialogs/RecipeGenerator/useWorkareaSize';
import GeneratorDialog, { GeneratorWorkspace } from '../GeneratorDialog';
import GeneratorField from '../GeneratorField';
import GeneratorFooter from '../GeneratorFooter';
import useProjectLabels from '../Projects/useProjectLabels';
import ResetToDefaultButton from '../ResetToDefaultButton';

import type { Field, Form } from './form';
import { defaults, nextHeight, parse } from './form';
import { labels, mm } from './labels';
import styles from './ModelSlicer.module.scss';
import Preview from './Preview';
import { AXES } from './types';
import useSlicing from './useSlicing';

interface ModelSlicerProps {
  onClose: () => void;
}

export default function ModelSlicer({ onClose }: ModelSlicerProps) {
  const { lang, locale } = useProjectLabels();
  const t = labels[locale];
  const r = lang.recipe_generator;
  const mobile = useIsMobile();
  const area = useWorkareaSize();
  const bed = useMemo<[number, number]>(
    () => [area.width, area.height].map((v) => Math.floor((v / SCENE_PER_MM) * 1000) / 1000) as [number, number],
    [area.width, area.height],
  );
  const initial = useMemo(() => defaults(bed), [bed]);
  const [form, setForm] = useState(initial);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const importing = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const { invalid, ranges, request } = useMemo(() => parse(form, bed), [bed, form]);
  const response = useSlicing(request);
  const comparison = response && 'selected' in response ? response : undefined;
  const result = response && 'error' in response ? response : comparison?.selected;
  const plan = result && 'build' in result ? result : undefined;
  const delta = plan ? plan.actual - plan.target : 0;
  const requiresConfirmation = Math.abs(delta) > 0.000001;
  const ready = !!plan && !busy && (!requiresConfirmation || confirmed);
  const dirty = form !== initial;
  const update = (patch: Partial<Form>, reset = false) => {
    if (importing.current) return;

    setForm(reset ? initial : { ...form, ...patch });
    setFailed(false);
    setConfirmed(false);
  };

  const close = (event?: React.SyntheticEvent) => {
    if (importing.current || (event?.nativeEvent as KeyboardEvent | undefined)?.isComposing) return;

    if (!dirty) return onClose();

    alertCaller.popUp({
      buttons: [
        { autoFocus: true, isDismiss: true, label: lang.image_edit_panel.keep_editing, type: 'primary' },
        { label: lang.image_edit_panel.discard, onClick: onClose },
      ],
      id: 'model-slicer-discard',
      message: r.discard_confirm,
    });
  };

  const insert = async () => {
    if (!ready || !plan || importing.current) return;

    importing.current = true;
    setBusy(true);
    try {
      if (await importRecipeBuild({ title: t.title }, plan.build)) onClose();
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      importing.current = false;
      setBusy(false);
    }
  };
  const error = () => {
    if (!form.unit) return t.source;

    if (invalid.size) return t.editing;

    if (result && 'error' in result) {
      return (result.layer ? t.layer + ' ' + result.layer + ' · ' : '') + t.error[result.error];
    }

    return undefined;
  };
  const field = (key: Field, label: string, placeholder?: string) => (
    <GeneratorField
      error={invalid.has(key) ? ranges[key].join(' – ') + ' mm' : undefined}
      id={'slicer-' + key}
      label={label}
    >
      {(control) => (
        <Input
          {...control}
          disabled={busy}
          inputMode="decimal"
          onChange={(event) =>
            update(key === 'height' ? { height: event.target.value, scale: undefined } : { [key]: event.target.value })
          }
          placeholder={placeholder}
          status={invalid.has(key) ? 'error' : undefined}
          suffix="mm"
          value={form[key]}
        />
      )}
    </GeneratorField>
  );
  const sourceHeight = comparison?.dimensions[AXES.indexOf(form.axis)];

  return (
    <GeneratorDialog
      className={styles.dialog}
      closable={!busy}
      footer={
        <GeneratorFooter
          reset={<ResetToDefaultButton disabled={!dirty || busy} iconOnly={mobile} onReset={() => update({}, true)} />}
        >
          <Button disabled={busy} onClick={() => close()}>
            {lang.global.cancel}
          </Button>
          <Button disabled={!ready} loading={busy} onClick={insert} type="primary">
            {failed ? r.retry : lang.generators.general.import_to_canvas}
          </Button>
        </GeneratorFooter>
      }
      maskClosable={false}
      onCancel={close}
      open
      title={t.title}
    >
      <GeneratorWorkspace
        data-generator-project="model-slicer"
        preview={
          <Preview error={error()} plan={plan} progress={response && 'axis' in response ? response : undefined} t={t} />
        }
      >
        <div className={styles.source}>
          <input
            accept=".stl"
            aria-label={t.upload}
            disabled={busy}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];

              event.target.value = '';

              if (file) update({ file, height: '', holes: 'none', scale: undefined, unit: null });
            }}
            ref={input}
            type="file"
          />
          <div className={styles.file}>
            <strong dir="auto" title={form.file?.name}>
              {form.file?.name ?? t.example}
            </strong>
            <Button disabled={busy} icon={<FolderOpenOutlined />} onClick={() => input.current?.click()}>
              {t.upload}
            </Button>
          </div>
          <small>{t.local}</small>
          {form.file && (
            <GeneratorField group id="slicer-unit" label={t.source}>
              {(control) => (
                <Segmented
                  {...control}
                  block
                  disabled={busy}
                  onChange={(unit) => update({ scale: undefined, unit: unit === 'mm' ? 'mm' : 'in' })}
                  options={['mm', 'in']}
                  value={form.unit ?? ''}
                />
              )}
            </GeneratorField>
          )}
          {comparison && (
            <small>
              {t.native} · {comparison.dimensions.map(mm).join(' × ')} mm
            </small>
          )}
        </div>
        <div className={styles.pair}>
          {field('height', t.height, sourceHeight ? String(mm(sourceHeight)) : t.native)}
          {field('thickness', t.thickness)}
        </div>
        <div aria-label={t.axis} className={styles.compare} role="group">
          <div>
            <strong>{t.axis}</strong>
            <span>{t.count}</span>
            <span>{t.sheets}</span>
            <span>{t.contact} mm²</span>
          </div>
          {AXES.map((axis, i) => {
            const stats = comparison?.axes[axis];
            const next = comparison && sourceHeight ? nextHeight(form, sourceHeight, comparison.dimensions[i]) : null;
            const invalidHeight =
              next?.height && (Number(next.height) < ranges.height[0] || Number(next.height) > ranges.height[1]);

            return (
              <button
                aria-pressed={form.axis === axis}
                disabled={busy || !next || Boolean(invalidHeight)}
                key={axis}
                onClick={() => {
                  if (!next || axis === form.axis) return;

                  update({ axis, ...next });
                }}
                title={stats && 'error' in stats ? t.error[stats.error] : undefined}
                type="button"
              >
                <strong>{axis}</strong>
                {stats && !('error' in stats) ? (
                  <>
                    <span>{stats.count}</span>
                    <span>{stats.sheets}</span>
                    <span>{stats.minimum === null ? '–' : mm(stats.minimum)}</span>
                  </>
                ) : (
                  <span>{stats ? '!' : '–'}</span>
                )}
              </button>
            );
          })}
        </div>
        {requiresConfirmation && plan && (
          <Checkbox checked={confirmed} disabled={busy} onChange={(e) => setConfirmed(e.target.checked)}>
            {t.adjust} · {mm(plan.target)} → {mm(plan.actual)} mm ({delta > 0 ? '+' : ''}
            {mm(delta)} mm)
          </Checkbox>
        )}
        <GeneratorField group id="slicer-holes" label={t.holes}>
          {(control) => (
            <Segmented<Form['holes']>
              {...control}
              block
              disabled={busy}
              onChange={(holes) => update({ holes })}
              options={(['none', 'pin', 'pair'] as const).map((value) => ({ label: t[value], value }))}
              value={form.holes}
            />
          )}
        </GeneratorField>
        {form.holes !== 'none' && (
          <>
            <div className={styles.pair}>
              {field('diameter', t.diameter)}
              {form.holes === 'pair' && field('spacing', t.gap)}
            </div>
            <Checkbox
              checked={form.auto}
              disabled={busy}
              onChange={(e) =>
                update({
                  auto: e.target.checked,
                  ...(!e.target.checked && plan?.offsets
                    ? { x: String(plan.offsets[0]), y: String(plan.offsets[1]) }
                    : {}),
                })
              }
            >
              {t.auto} {form.auto && plan?.offsets && '· ' + plan.offsets.join(', ') + ' mm'}
            </Checkbox>
            {!form.auto && (
              <>
                <div className={styles.muted}>{t.offsets}</div>
                <div className={styles.pair}>
                  {field('x', 'X')}
                  {field('y', 'Y')}
                </div>
              </>
            )}
          </>
        )}
        <div className={styles.muted}>
          {t.bed} · {bed.join(' × ')} mm
        </div>
        <div className={styles.pair}>
          {field('width', t.width)}
          {field('depth', t.depth)}
        </div>
        {failed && (
          <span className={styles.error} role="alert">
            {r.errors.import_failed}
          </span>
        )}
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
}
