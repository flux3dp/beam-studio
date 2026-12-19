import React, { useEffect, useMemo, useRef, useState } from 'react';

import { Button, Checkbox, Input, Segmented } from 'antd';

import alertCaller from '@core/app/actions/alert-caller';
import { useIsMobile } from '@core/app/stores/screenStore';

import { BUILD_QUIET_MS, SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import { importRecipeBuild } from '../../dialogs/RecipeGenerator/exportToCanvas';
import useWorkareaSize from '../../dialogs/RecipeGenerator/useWorkareaSize';
import GeneratorDialog, { GeneratorWorkspace } from '../GeneratorDialog';
import GeneratorField from '../GeneratorField';
import GeneratorFooter from '../GeneratorFooter';
import useProjectLabels from '../Projects/useProjectLabels';
import ResetToDefaultButton from '../ResetToDefaultButton';

import ArtworkPanel from './ArtworkPanel';
import type { Brief } from './ArtworkPanel';
import { buildStack, defaults } from './build';
import type { Settings } from './build';
import ColorPanel from './ColorPanel';
import { original, paintStack, sheetColors } from './colors';
import type { Raster } from './contours';
import FramePicker from './FramePicker';
import { silhouetteFrame } from './frames';
import { labels } from './labels';
import styles from './Layered.module.scss';
import Preview from './Preview';
import { promptFor } from './prompt';
import useArtwork from './useArtwork';

const startBrief: Brief = { drafts: {}, subject: '', theme: 0 };
const initial = {
  ...defaults,
  animalRim: '4',
  bridge: String(defaults.bridge),
  outlineName: '',
  pin: String(defaults.pin),
  radius: String(defaults.radius),
  rim: String(defaults.rim),
  stock: String(defaults.stock),
  support: true,
  width: String(defaults.width),
};

type Form = typeof initial;
type Tab = 'adjust' | 'art' | 'color';
type Dimension = 'bridge' | 'pin' | 'radius' | 'rim' | 'stock' | 'width';

const bounds: Record<Dimension, [number, number]> = {
  bridge: [1, 6],
  pin: [0, 8],
  radius: [0, 300],
  rim: [3, 40],
  stock: [0.5, 12],
  width: [40, 600],
};
const parse = (form: Form, key: Dimension) => {
  const value = key === 'rim' && silhouetteFrame(form.frame) ? form.animalRim : form[key];
  const text = value.trim().replace(',', '.');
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
        pin: silhouetteFrame(form.frame) ? 0 : parse(form, 'pin'),
        radius: form.frame === 'rounded' ? parse(form, 'radius') : 0,
        rim: parse(form, 'rim'),
        stock: parse(form, 'stock'),
        width: parse(form, 'width'),
      };

      const value = buildStack(raster, settings, name);
      // The geometry kernel clamps oversized corners. In the editor, require
      // the requested value to agree with the radius that will be cut.
      const oversized =
        typeof value === 'object' &&
        settings.frame === 'rounded' &&
        settings.radius > Math.min(value.widthMm, value.heightMm) / 2;

      setResult({ form, raster, value: oversized ? 'size' : value });
    }, BUILD_QUIET_MS);

    return () => window.clearTimeout(timer);
  }, [raster, form, name]);

  const current = raster && result?.raster === raster ? result : undefined;
  const pending = !!raster && current?.form !== form;

  return { pending, result: pending && typeof current?.value === 'string' ? undefined : current?.value };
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
  const [brief, setBrief] = useState(startBrief);
  const prompt =
    brief.drafts[brief.theme] ??
    (brief.theme < 0 && !brief.subject.trim()
      ? ''
      : promptFor(brief.theme, form.layers, brief.theme < 0 ? brief.subject : ''));
  const [tab, setTab] = useState<Tab>('art');
  const [mode, setMode] = useState('stack');
  const [selected, setSelected] = useState(0);
  const [finish, setFinish] = useState(original);
  const settings = useRef<HTMLDivElement>(null);
  const shaped = silhouetteFrame(form.frame);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingOutline, setLoadingOutline] = useState(false);
  const importing = useRef(false);
  const art = useArtwork(t);
  const raster = useMemo(
    () =>
      art.source === 'ai' && art.raster
        ? { ...art.raster, ground: form.support && !form.discard && !form.invert && form.detail > 0, poster: true }
        : art.raster,
    [art.source, art.raster, form.support, form.discard, form.invert, form.detail],
  );
  const { pending, result } = useBuild(raster, form, t.layer);
  const stack = typeof result === 'object' ? result : undefined;
  const count = stack?.parts.length ?? form.layers;
  const colors = useMemo(() => sheetColors(finish, count), [finish, count]);
  const build = useMemo(() => stack && paintStack(stack, colors), [stack, colors]);
  const sheet = Math.min(selected, count - 1);
  const changeTab = (value: Tab) => {
    setTab(value);

    if (value === 'color' && !['spread', 'stack'].includes(mode)) setMode('stack');

    settings.current?.scrollTo({ top: 0 });
  };
  const tooBig =
    build && (build.widthMm * SCENE_PER_MM > area.width + 1e-6 || build.heightMm * SCENE_PER_MM > area.height + 1e-6);
  const error =
    art.error ||
    (typeof result === 'string'
      ? result === 'frame' && shaped
        ? t.animalError
        : t[result]
      : tooBig
        ? `${r.errors.exceeds_work_area} (${mm(area.width / SCENE_PER_MM)} × ${mm(area.height / SCENE_PER_MM)} mm)`
        : failed
          ? r.errors.import_failed
          : '');
  const caption = build
    ? `${mm(build.widthMm)} × ${mm(build.heightMm)} × ${mm(build.parts.length * build.parts[0].thickness)} mm · ${build.parts.length} / ${form.layers}`
    : '';
  const dirty =
    (Object.keys(form) as Array<keyof Form>).some((key) => form[key] !== initial[key]) ||
    art.hasArtwork ||
    art.source !== 'example' ||
    art.example !== 'alpine' ||
    brief !== startBrief ||
    finish !== original;
  const update = (next: Partial<Form>) => {
    setFailed(false);

    // Reversed palettes store physical sheet 1 at the last palette index.
    // Keep its manual edits on the same sheet when the user adds a layer.
    if (next.layers !== undefined && finish.reversed && Object.keys(finish.edits).length) {
      const delta = next.layers - form.layers;

      setFinish({
        ...finish,
        edits: Object.fromEntries(Object.entries(finish.edits).map(([index, color]) => [Number(index) + delta, color])),
      });
    }

    setForm((previous) => ({ ...previous, ...next }));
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
    if (pending || loadingOutline || !build || tooBig || importing.current) return;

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
          onChange={(e) => update({ [key === 'rim' && shaped ? 'animalRim' : key]: e.target.value })}
          suffix="mm"
          value={key === 'rim' && shaped ? form.animalRim : form[key]}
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
              disabled={!dirty || busy || loadingOutline}
              iconOnly={mobile}
              onReset={() => {
                setForm(initial);
                art.reset();
                setFailed(false);
                setBrief(startBrief);
                setFinish(original);
                setSelected(0);
                setMode('stack');
                changeTab('art');
              }}
            />
          }
        >
          <Button disabled={busy} onClick={() => close()}>
            {lang.global.cancel}
          </Button>
          <Button
            disabled={pending || !build || tooBig || busy || loadingOutline}
            loading={busy}
            onClick={insert}
            type="primary"
          >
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
            coloring={tab === 'color'}
            colors={colors}
            error={error}
            frame={form.frame}
            loading={!!art.pending || pending}
            mode={mode}
            onMode={setMode}
            onSelect={setSelected}
            outline={form.outline}
            raster={art.raster}
            requested={form.layers}
            sheet={sheet}
            t={t}
            theme={
              art.source === 'ai' && !art.raster
                ? brief.drafts[brief.theme] === undefined
                  ? brief.theme
                  : -1
                : undefined
            }
          />
        }
        settingsRef={settings}
      >
        <div className={styles.nav}>
          <Segmented<Tab>
            aria-label={t.tabTitle}
            block
            disabled={busy}
            onChange={changeTab}
            options={(['art', 'color', 'adjust'] as const).map((value) => ({ label: t[value], value }))}
            value={tab}
          />
        </div>
        <div className={styles.settings}>
          {error && (
            <span className={styles.error} role="alert">
              {error}
            </span>
          )}
          {tab === 'art' && (
            <>
              <ArtworkPanel
                art={art}
                brief={brief}
                colors={colors}
                disabled={busy}
                onBrief={setBrief}
                onChange={() => {
                  setFailed(false);
                  setMode('stack');
                }}
                prompt={prompt}
                t={t}
              />
              <FramePicker
                color={colors[colors.length - 1]}
                disabled={busy || art.pending === 'generate'}
                frame={form.frame}
                loading={loadingOutline}
                name={form.outlineName}
                onLoading={setLoadingOutline}
                onSelect={(frame, outline, name) => {
                  update(
                    outline ? { frame, outline, outlineName: name, panX: 0, panY: 0, zoom: defaults.zoom } : { frame },
                  );

                  if (mode === 'source') setMode('stack');
                }}
                outline={form.outline}
                t={t}
              />
              {shaped && art.raster && (
                <details>
                  <summary>{t.position}</summary>
                  {(['zoom', 'panX', 'panY'] as const).map((axis) => (
                    <label className={styles.position} key={axis}>
                      {t[axis]}
                      <input
                        aria-label={t[axis]}
                        className={styles.slider}
                        disabled={busy}
                        id={`layered-${axis}`}
                        max={axis === 'zoom' ? 140 : 20}
                        min={axis === 'zoom' ? 70 : -20}
                        onChange={(e) => {
                          update({ [axis]: Number(e.target.value) });

                          if (mode === 'source') setMode('stack');
                        }}
                        type="range"
                        value={form[axis]}
                      />
                      <span>{form[axis]}%</span>
                    </label>
                  ))}
                  <Button
                    disabled={busy || (form.zoom === defaults.zoom && !form.panX && !form.panY)}
                    onClick={() => update({ panX: 0, panY: 0, zoom: defaults.zoom })}
                    size="small"
                    type="link"
                  >
                    {t.center}
                  </Button>
                </details>
              )}
              {form.frame === 'rounded' && (
                <div className={styles.fields}>
                  {field('radius')}
                  <div className={styles.hint}>{t.radiusHint}</div>
                </div>
              )}
              <GeneratorField group id="layered-count" label={t.sheets}>
                {(control) => (
                  <Segmented
                    {...control}
                    block
                    disabled={busy || art.pending === 'generate'}
                    onChange={(layers) => update({ layers })}
                    options={[2, 3, 4, 5, 6]}
                    value={form.layers}
                  />
                )}
              </GeneratorField>
              <div className={styles.fields}>
                {field('width')}
                {field('stock')}
              </div>
            </>
          )}
          {tab === 'color' && (
            <ColorPanel
              colors={colors}
              disabled={busy}
              finish={finish}
              onChange={setFinish}
              onSelect={(i) => {
                setSelected(i);

                if (mode !== 'spread') setMode('stack');
              }}
              sheet={sheet}
              t={t}
            />
          )}
          {tab === 'adjust' && (
            <>
              <div className={styles.fields}>
                {field('rim')}
                {!shaped && field('pin')}
              </div>
              <span className={styles.hint}>{shaped ? t.holesOff : t.holeHint}</span>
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
              {art.source !== 'example' && (
                <GeneratorField hint={t.cleanHint} id="layered-detail" label={`${t.clean} · ${form.detail} mm`}>
                  {(control) => (
                    <input
                      {...control}
                      className={styles.slider}
                      disabled={busy}
                      max={4}
                      min={0}
                      onChange={(e) => update({ detail: Number(e.target.value) })}
                      step={0.2}
                      type="range"
                      value={form.detail}
                    />
                  )}
                </GeneratorField>
              )}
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
              <Checkbox checked={form.invert} disabled={busy} onChange={(e) => update({ invert: e.target.checked })}>
                {t.invert}
              </Checkbox>
              <Checkbox checked={form.discard} disabled={busy} onChange={(e) => update({ discard: e.target.checked })}>
                {t.discard}
              </Checkbox>
              {art.source === 'ai' && !form.discard && !form.invert && form.detail > 0 && (
                <div>
                  <Checkbox
                    checked={form.support}
                    disabled={busy}
                    onChange={(e) => update({ support: e.target.checked })}
                  >
                    {t.ground}
                  </Checkbox>
                  <div className={styles.hint}>{t.groundHint}</div>
                </div>
              )}
              {!form.discard && field('bridge')}
            </>
          )}
        </div>
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
}
