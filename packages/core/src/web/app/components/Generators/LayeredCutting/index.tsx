import React, { useEffect, useRef, useState } from 'react';

import { UploadOutlined } from '@ant-design/icons';
import { Button, Checkbox, Input, Segmented } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import { useIsMobile } from '@core/app/stores/screenStore';

import { AI_COST_PER_IMAGE } from '../../AiGenerate/constants';
import { BUILD_QUIET_MS, SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import { importRecipeBuild } from '../../dialogs/RecipeGenerator/exportToCanvas';
import useWorkareaSize from '../../dialogs/RecipeGenerator/useWorkareaSize';
import GeneratorDialog, { GeneratorWorkspace } from '../GeneratorDialog';
import GeneratorField from '../GeneratorField';
import GeneratorFooter from '../GeneratorFooter';
import useProjectLabels from '../Projects/useProjectLabels';
import ResetToDefaultButton from '../ResetToDefaultButton';

import ArtworkChoices from './ArtworkChoices';
import { buildStack, defaults, palettes } from './build';
import type { Settings } from './build';
import type { Raster } from './contours';
import { labels } from './labels';
import styles from './Layered.module.scss';
import Preview from './Preview';
import { promptFor } from './prompt';
import useArtwork from './useArtwork';
import type { Source } from './useArtwork';

const initial = {
  ...defaults,
  bridge: String(defaults.bridge),
  pin: String(defaults.pin),
  rim: String(defaults.rim),
  stock: String(defaults.stock),
  width: String(defaults.width),
};

type Form = typeof initial;
type Dimension = 'bridge' | 'pin' | 'rim' | 'stock' | 'width';

const bounds: Record<Dimension, [number, number]> = {
  bridge: [1, 6],
  pin: [0, 8],
  rim: [3, 40],
  stock: [0.5, 12],
  width: [40, 600],
};
const parse = (form: Form, key: Dimension) => {
  const text = form[key].trim().replace(',', '.');
  const n = Number(text);
  const [min, max] = bounds[key];

  return /^(?:\d+\.?\d*|\.\d+)$/.test(text) && n >= min && n <= max ? n : Number.NaN;
};
const mm = (value: number) => Number(value.toFixed(2));

function useBuild(raster: Raster | undefined, form: Form, name: string) {
  const [result, setResult] = useState<{ form: Form; raster: Raster; value: ReturnType<typeof buildStack> }>();

  useEffect(() => {
    if (!raster) return;

    const timer = window.setTimeout(() => {
      const settings: Settings = {
        ...form,
        bridge: parse(form, 'bridge'),
        pin: parse(form, 'pin'),
        rim: parse(form, 'rim'),
        stock: parse(form, 'stock'),
        width: parse(form, 'width'),
      };

      setResult({ form, raster, value: buildStack(raster, settings, name) });
    }, BUILD_QUIET_MS);

    return () => window.clearTimeout(timer);
  }, [raster, form, name]);

  return result?.form === form && result.raster === raster ? result.value : undefined;
}

interface LayeredCuttingProps {
  onClose: () => void;
}

export default function LayeredCutting({ onClose }: LayeredCuttingProps) {
  const { lang, locale } = useProjectLabels();
  const t = labels[locale];
  const r = lang.recipe_generator;
  const mobile = useIsMobile();
  const area = useWorkareaSize();
  const [form, setForm] = useState(initial);
  const [prompt, setPrompt] = useState(() => promptFor(0, initial.layers));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const importing = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  const art = useArtwork(t);
  const result = useBuild(art.raster, form, t.layer);
  const build = typeof result === 'object' ? result : undefined;
  const tooBig =
    build && (build.widthMm * SCENE_PER_MM > area.width + 1e-6 || build.heightMm * SCENE_PER_MM > area.height + 1e-6);
  const error =
    art.error ||
    (typeof result === 'string'
      ? t[result]
      : tooBig
        ? `${r.errors.exceeds_work_area} (${mm(area.width / SCENE_PER_MM)} × ${mm(area.height / SCENE_PER_MM)} mm)`
        : failed
          ? r.errors.import_failed
          : '');
  const caption = build
    ? `${mm(build.widthMm)} × ${mm(build.heightMm)} × ${mm(build.parts.length * build.parts[0].thickness)} mm · ${build.parts.length} / ${form.layers}`
    : '';
  const dirty =
    form !== initial || art.source !== 'example' || art.example !== 'alpine' || prompt !== promptFor(0, initial.layers);
  const theme = t.themes.findIndex((_, i) => prompt === promptFor(i, form.layers));
  const update = (next: Partial<Form>) => {
    setFailed(false);

    if (next.layers && theme >= 0) setPrompt(promptFor(theme, next.layers));

    setForm({ ...form, ...next });
  };
  const close = (event?: React.SyntheticEvent) => {
    if (importing.current || (event?.nativeEvent as KeyboardEvent | undefined)?.isComposing) return;

    if (!dirty) return onClose();

    alertCaller.popUp({
      buttons: [
        { autoFocus: true, isDismiss: true, label: lang.image_edit_panel.keep_editing, type: 'primary' },
        { label: lang.image_edit_panel.discard, onClick: onClose },
      ],
      message: art.pending === 'generate' ? t.history : r.discard_confirm,
    });
  };
  const insert = async () => {
    if (!build || tooBig || importing.current) return;

    importing.current = true;
    setBusy(true);
    try {
      if (await importRecipeBuild({ title: t.title }, build)) {
        onClose();

        return;
      }

      setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      importing.current = false;
      setBusy(false);
    }
  };
  const field = (key: Dimension) => (
    <GeneratorField
      error={Number.isNaN(parse(form, key)) ? `${bounds[key].join('–')} mm` : undefined}
      id={`layered-${key}`}
      label={t[key]}
    >
      {(control) => (
        <Input
          {...control}
          disabled={busy}
          inputMode="decimal"
          onChange={(e) => update({ [key]: e.target.value })}
          suffix="mm"
          value={form[key]}
        />
      )}
    </GeneratorField>
  );

  return (
    <GeneratorDialog
      className={styles.dialog}
      closable={!busy}
      footer={
        <GeneratorFooter
          reset={
            <ResetToDefaultButton
              disabled={!dirty || busy}
              iconOnly={mobile}
              onReset={() => {
                setForm(initial);
                art.select('example');
                art.setExample('alpine');
                setFailed(false);
                setPrompt(promptFor(0, initial.layers));
              }}
            />
          }
        >
          <Button disabled={busy} onClick={() => close()}>
            {lang.global.cancel}
          </Button>
          <Button disabled={!build || tooBig || busy} loading={busy} onClick={insert} type="primary">
            {lang.generators.general.import_to_canvas}
          </Button>
        </GeneratorFooter>
      }
      maskClosable={false}
      onCancel={close}
      open
      title={t.title}
    >
      <GeneratorWorkspace
        data-generator-project="layered-cutting"
        preview={
          <Preview
            build={build}
            caption={caption}
            error={error}
            loading={!!art.pending || (!!art.raster && !result)}
            raster={art.raster}
            requested={form.layers}
            t={t}
            theme={art.source === 'ai' && !art.raster ? theme : undefined}
          />
        }
      >
        <div className={styles.settings}>
          <GeneratorField group id="layered-source" label={t.source}>
            {(control) => (
              <Segmented<Source>
                {...control}
                block
                disabled={busy}
                onChange={(source) => {
                  art.select(source);
                  setFailed(false);
                }}
                options={(['example', 'image', 'ai'] as const).map((value) => ({ label: t[value], value }))}
                value={art.source}
              />
            )}
          </GeneratorField>
          {art.source === 'example' && (
            <ArtworkChoices
              disabled={busy}
              kind="example"
              onChange={(id) => {
                art.setExample(id);
                setFailed(false);
              }}
              palette={form.palette}
              t={t}
              value={art.example}
            />
          )}
          {art.source === 'image' && (
            <>
              <input
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(event) => {
                  const selected = event.target.files?.[0];

                  if (selected) void art.load(selected);

                  event.target.value = '';
                }}
                ref={file}
                type="file"
              />
              <Button disabled={busy || !!art.pending} icon={<UploadOutlined />} onClick={() => file.current?.click()}>
                {t.choose}
              </Button>
              <div className={styles.hint}>{art.filename && !art.error ? art.filename : t.fileHint}</div>
            </>
          )}
          {art.source === 'ai' && (
            <>
              <ArtworkChoices
                disabled={busy || !!art.pending}
                kind="ai"
                onChange={(i) => setPrompt(promptFor(i, form.layers))}
                t={t}
                value={theme}
              />
              <GeneratorField id="layered-prompt" label={t.prompt}>
                {(control) => (
                  <Input.TextArea
                    {...control}
                    autoSize={{ maxRows: 5, minRows: 3 }}
                    disabled={busy || !!art.pending}
                    maxLength={2000}
                    onChange={(e) => setPrompt(e.target.value)}
                    value={prompt}
                  />
                )}
              </GeneratorField>
              <Button
                disabled={!prompt.trim() || !!art.pending || busy}
                loading={art.pending === 'generate'}
                onClick={() => void art.load(undefined, prompt)}
              >
                {art.pending === 'generate'
                  ? `${t.waiting} · ${art.seconds} s`
                  : art.signedIn
                    ? `${t.generate} · ${AI_COST_PER_IMAGE} ${t.credits}`
                    : t.login}
              </Button>
              {art.pending === 'generate' ? (
                <span className={styles.hint}>{t.history}</span>
              ) : (
                art.signedIn && (
                  <Button disabled={busy || !!art.pending} onClick={() => void art.load()} type="link">
                    {t.reuse}
                  </Button>
                )
              )}
            </>
          )}
          {error && (
            <span className={styles.error} role="alert">
              {error}
            </span>
          )}
          <GeneratorField group id="layered-count" label={t.sheets}>
            {(control) => (
              <Segmented
                {...control}
                block
                disabled={busy}
                onChange={(layers) => update({ layers })}
                options={[2, 3, 4, 5, 6]}
                value={form.layers}
              />
            )}
          </GeneratorField>
          <div className={styles.fields}>
            {field('width')}
            {field('stock')}
            {field('rim')}
            {field('pin')}
          </div>
          <span className={styles.hint}>{t.holeHint}</span>
          <GeneratorField group id="layered-palette" label={t.palette}>
            {(control) => (
              <Segmented
                {...control}
                block
                disabled={busy}
                onChange={(palette) => update({ palette })}
                options={t.colors.map((label, value) => ({
                  label: (
                    <span className={styles.palette}>
                      <span aria-hidden>
                        {palettes[value].map((color) => (
                          <span key={color} style={{ background: color }} />
                        ))}
                      </span>
                      {label}
                    </span>
                  ),
                  value,
                }))}
                value={form.palette}
              />
            )}
          </GeneratorField>
          <GeneratorField group id="layered-smoothing" label={t.smoothing}>
            {(control) => (
              <Segmented
                {...control}
                block
                disabled={busy}
                onChange={(smoothing) => update({ smoothing })}
                options={t.levels.map((label, value) => ({ label, value }))}
                value={form.smoothing}
              />
            )}
          </GeneratorField>
          <Checkbox checked={form.discard} disabled={busy} onChange={(e) => update({ discard: e.target.checked })}>
            {t.discard}
          </Checkbox>
          <details>
            <summary>{t.more}</summary>
            <div className={styles.settings}>
              <Checkbox checked={form.invert} disabled={busy} onChange={(e) => update({ invert: e.target.checked })}>
                {t.invert}
              </Checkbox>
              <GeneratorField id="layered-shift" label={`${t.shift} · ${form.shift}`}>
                {(control) => (
                  <input
                    {...control}
                    className={styles.slider}
                    disabled={busy}
                    max={40}
                    min={-40}
                    onChange={(e) => update({ shift: Number(e.target.value) })}
                    type="range"
                    value={form.shift}
                  />
                )}
              </GeneratorField>
              {!form.discard && field('bridge')}
            </div>
          </details>
        </div>
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
}
