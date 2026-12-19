import React, { useEffect, useRef, useState } from 'react';

import { BulbOutlined, DownOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Input, Segmented, Select, Spin } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import { useIsMobile } from '@core/app/stores/screenStore';
import { getRoleColor } from '@core/helpers/designTokens';

import ThemedButton from '../../common/ThemedButton';
import FontField from '../../dialogs/RecipeGenerator/components/FontField';
import { BUILD_QUIET_MS, SCENE_PER_MM } from '../../dialogs/RecipeGenerator/constants';
import { importRecipeBuild } from '../../dialogs/RecipeGenerator/exportToCanvas';
import useWorkareaSize from '../../dialogs/RecipeGenerator/useWorkareaSize';
import GeneratorDialog, { GeneratorWorkspace } from '../GeneratorDialog';
import GeneratorField from '../GeneratorField';
import GeneratorFooter from '../GeneratorFooter';
import { getRememberedSettings, isSameSettings, rememberSettings } from '../rememberedSettings';
import ResetToDefaultButton from '../ResetToDefaultButton';

import Assembly from './Assembly';
import type { Outcome } from './build';
import { buildProject } from './build';
import Drawing from './Drawing';
import type { Form } from './form';
import { defaultForm, parse, selectStyle, sourceLines, stepOf } from './form';
import PrintPreview from './Keepsakes/PrintPreview';
import { printSize } from './Keepsakes/printSize';
import StylePicker from './Models/StylePicker';
import ConstructionPicker from './Models/vehicles/ConstructionPicker';
import styles from './ProjectDialog.module.scss';
import type { NumberField, Project } from './types';
import useProjectLabels from './useProjectLabels';
import { frameStand } from './Workshop/frameStand';

interface ProjectDialogProps {
  onClose: () => void;
  project: Project;
}

const previewTheme = {
  components: {
    Segmented: {
      itemSelectedBg: getRoleColor('chrome', 'light'),
      itemSelectedColor: getRoleColor('on-chrome', 'light'),
      trackBg: getRoleColor('canvas-surround', 'light'),
    },
  },
};

function useBuild(project: Project, form: Form, { height, width }: ReturnType<typeof useWorkareaSize>) {
  const [last, setLast] = useState<{ form: Form; height: number; result: Outcome; width: number }>();

  useEffect(() => {
    let current = true;
    const update = async () => {
      try {
        const result = await buildProject(project, form, {
          height: height / SCENE_PER_MM,
          width: width / SCENE_PER_MM,
        });

        if (current) setLast({ form, height, result, width });
      } catch (error) {
        console.error('Failed to generate project', error);

        if (current) setLast({ form, height, result: { error: 'failed' }, width });
      }
    };
    const timer = setTimeout(update, BUILD_QUIET_MS);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [form, height, project, width]);

  // Keep the same WebGL context while a new size is being calculated. Never import a stale plan.
  return {
    hasAssembly: !!(last && 'build' in last.result && last.result.build.parts?.length),
    result: last?.form === form && last.height === height && last.width === width ? last.result : null,
  };
}

const mm = (value: number) => Number(value.toFixed(2));

function focusFirstSetting(settings: HTMLDivElement | null) {
  if (!settings || window.innerWidth <= 600 || settings.contains(document.activeElement)) return;

  const selected = settings.querySelector<HTMLInputElement>('[data-style-picker] input:checked');

  if (selected) return selected.focus({ preventScroll: true });

  settings
    .querySelector<HTMLElement>('textarea, input:not([type="hidden"]):not([type="file"])')
    ?.focus({ preventScroll: true });
}

export default function ProjectDialog({ onClose, project }: ProjectDialogProps) {
  const { lang, locale, t } = useProjectLabels();
  const isMobile = useIsMobile();
  const r = lang.recipe_generator;
  const defaults = defaultForm(project);
  const [initial] = useState(() => {
    const saved = getRememberedSettings<Form>(project.id);

    return saved ? { ...saved, dimensions: { ...defaults.dimensions, ...saved.dimensions } } : defaults;
  });
  const [form, setForm] = useState(initial);
  const settings = useRef<HTMLDivElement>(null);
  const [frame] = useState(() => (project.id === 'G17' ? frameStand(getRememberedSettings<Form>('G15')) : undefined));
  const [view, setView] = useState(project.id === 'G54' ? 'paths' : 'auto');
  const [photo, setPhoto] = useState('');
  const [sheet, setSheet] = useState(0);
  const paths = view === 'paths';
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const importing = useRef(false);
  const area = useWorkareaSize();
  const { invalid, issue, lines, maxChars, maxLines, values } = parse(project, form);
  const title = (project.variantName?.(values) ?? project.name)[locale];
  const isPrint = project.id === 'G15' && !!values.layout;
  const feedback = !invalid.size && project.feedback?.(values);
  const instructions = !invalid.size ? project.instructions?.(values) : undefined;
  const styleField = project.instructions && project.fields[0];
  const construction = project.id === 'G55' && project.fields.find((field) => field.key === 'construction');
  const visible = project.fields.filter(
    (field) => field !== styleField && field !== construction && (!field.visible || field.visible(values)),
  );
  // Group the fold controls when the box dimensions fill complete rows.
  const creaseIndex = project.id === 'G54' ? visible.findIndex(({ key }) => key === 'crease') : -1;
  const splitAt = creaseIndex > 0 && creaseIndex % 2 === 0 ? creaseIndex : visible.length;
  const fieldError = (field: NumberField) =>
    issue?.key === field.key ? issue.message[locale] : sprintf(t.range, field.min, field.max, stepOf(field));
  const { hasAssembly, result } = useBuild(project, form, area);
  const build = result && 'build' in result ? result.build : null;
  const assembled = (view === 'auto' || view === 'assembly') && hasAssembly;
  const pages = build?.pages;
  const sheetOptions = pages?.map((_, i) => ({ label: locale ? `第 ${i + 1} 板` : `Sheet ${i + 1}`, value: i }));
  const index = pages ? Math.min(sheet, pages.length - 1) : 0;
  const display =
    build && pages
      ? {
          ...build,
          cut: pages[index].map((i) => build.cut[i]),
          engrave: build.engravePages
            ? build.engravePages[index].map((i) => build.engrave[i])
            : index
              ? []
              : build.engrave,
        }
      : build;
  const fontIssue = result && 'fontIssue' in result ? result.fontIssue : undefined;
  const error = result && 'error' in result ? result.error : null;
  const tooBig =
    build && (build.widthMm * SCENE_PER_MM > area.width + 1e-6 || build.heightMm * SCENE_PER_MM > area.height + 1e-6);
  const ready = !!build && !tooBig && !busy;
  const limit = sprintf(t.limit, maxLines, maxChars);
  const update = (next: Partial<Form>) => {
    if (importing.current) return;

    setFailed(false);
    setSheet(0);
    setForm({ ...form, ...next });
  };
  const requestClose = (event?: React.SyntheticEvent) => {
    if (importing.current || (event?.nativeEvent as KeyboardEvent | undefined)?.isComposing) return;

    if (isSameSettings(initial, form)) return onClose();

    alertCaller.popUp({
      buttons: [
        { autoFocus: true, isDismiss: true, label: lang.image_edit_panel.keep_editing, type: 'primary' },
        { label: lang.image_edit_panel.discard, onClick: onClose },
      ],
      id: 'generator-project-discard',
      message: r.discard_confirm,
    });
  };
  const insert = async () => {
    if (!ready || !build || importing.current) return;

    importing.current = true;
    setBusy(true);
    try {
      if (await importRecipeBuild({ title }, build)) {
        rememberSettings(
          project.id,
          project.id === 'G08' && lines.length > 1 ? { ...form, text: defaults.text } : form,
        );
        onClose();
      } else {
        setFailed(true);
      }
    } catch (e) {
      console.error('Failed to import project', e);
      setFailed(true);
    } finally {
      importing.current = false;
      setBusy(false);
    }
  };
  const size = build ? `${mm(build.widthMm)} × ${mm(build.heightMm)} mm` : '';
  const pieces = build?.parts?.length;
  const countLabel = locale ? `${pieces} 片` : `${pieces} ${pieces === 1 ? 'pc' : 'pcs'}`;
  const fitMessage = project.id === 'G01' ? t.join : t.fit;
  const missingLine =
    fontIssue?.code === 'missing_glyphs' && maxLines > 1
      ? sourceLines(form.text).findIndex((line) => fontIssue.characters.some((character) => line.includes(character))) +
        1
      : 0;
  const textError = project.id === 'G02' && lines.length < 2 ? t.minimum : !lines.length ? r.errors.required : limit;

  const renderField = (field: NumberField) => {
    const change = (value: string) => {
      const track = project.styleSizes && Object.hasOwn(project.styleSizes[0], field.key);

      update({
        dimensions: { ...form.dimensions, [field.key]: value },
        ...(track && { overrides: Array.from(new Set([...(form.overrides ?? []), field.key])) }),
      });
    };
    const value = form.dimensions[field.key];

    return (
      <GeneratorField
        error={invalid.has(field.key) && fieldError(field)}
        id={`project-${field.key}`}
        key={field.key}
        label={field.label[locale]}
      >
        {(control) =>
          field.choices ? (
            <Select
              {...control}
              disabled={busy}
              onChange={change}
              options={field.choices.map((label, i) => ({ label: label[locale], value: String(i) }))}
              value={value}
            />
          ) : (
            <Input
              {...control}
              disabled={busy}
              inputMode={field.unit === 'count' ? 'numeric' : 'decimal'}
              onChange={(e) => change(e.target.value)}
              status={invalid.has(field.key) ? 'error' : undefined}
              suffix={field.unit === 'count' ? null : (field.unit ?? 'mm')}
              value={value}
            />
          )
        }
      </GeneratorField>
    );
  };

  const previewMessage = () => {
    if (error === 'fit') return fitMessage;

    if (error === 'failed') return r.errors.build_failed;

    if (fontIssue) {
      if (fontIssue.code !== 'missing_glyphs') return r.errors.font_unavailable;

      return [missingLine && (locale ? `第 ${missingLine} 行` : `Line ${missingLine}`), r.errors.missing_glyphs]
        .filter(Boolean)
        .join(' · ');
    }

    const field = project.fields.find(({ key }) => invalid.has(key));

    return (
      <span className={styles['field-message']}>
        <strong>{field ? field.label[locale] : project.text?.label[locale]}</strong>
        {field ? fieldError(field) : textError}
      </span>
    );
  };

  return (
    <GeneratorDialog
      afterOpenChange={(open) => {
        if (open) focusFirstSetting(settings.current);
      }}
      className={classNames(styles.dialog, styleField && styles.model)}
      closable={!busy}
      footer={
        <GeneratorFooter
          reset={
            <ResetToDefaultButton
              disabled={busy || isSameSettings(form, defaults)}
              iconOnly={isMobile}
              onReset={() => update(defaults)}
              outlined
              settingsRef={settings}
            />
          }
        >
          <Button disabled={busy} onClick={() => requestClose()}>
            {lang.global.cancel}
          </Button>
          <ThemedButton
            disabled={!ready}
            loading={busy}
            onClick={insert}
            theme="black"
            themeClassName={styles.import}
            type="primary"
          >
            {lang.generators.general.import_to_canvas}
          </ThemedButton>
        </GeneratorFooter>
      }
      maskClosable={false}
      onCancel={requestClose}
      open
      title={
        styleField && title !== project.name[locale] ? (
          <span className={styles.heading}>
            {project.name[locale]}
            <span className={styles.variant}>{title}</span>
          </span>
        ) : (
          title
        )
      }
    >
      <GeneratorWorkspace
        data-generator-project={project.id}
        preview={
          <div className={styles.preview}>
            <div className={styles.bar}>
              <ConfigProvider theme={previewTheme}>
                <Segmented
                  aria-label={lang.generators.general.design_preview}
                  onChange={setView}
                  options={[
                    { label: t.material, value: 'material' },
                    { label: t.paths, value: 'paths' },
                    ...(hasAssembly ? [{ label: '3D', value: 'assembly' }] : []),
                  ]}
                  value={assembled ? 'assembly' : paths ? 'paths' : 'material'}
                />
              </ConfigProvider>
              <span>{assembled && pieces ? countLabel : size}</span>
            </div>
            <div className={styles.artwork} data-plan={project.id}>
              {assembled ? (
                <Assembly label={title} plan={build} projectId={project.id} />
              ) : display ? (
                <Drawing
                  label={`${title} · ${size}`}
                  paths={paths}
                  photo={
                    isPrint && !index && photo
                      ? { ...printSize(values), inset: values.border - values.overlap, url: photo }
                      : undefined
                  }
                  plan={display}
                  sweepMm={project.id === 'G21' && values.hardware ? values.hand : undefined}
                />
              ) : !result ? (
                <Spin delay={250} />
              ) : (
                previewMessage()
              )}
              {styleField && assembled && build && (
                <div className={styles.gesture}>
                  {locale ? '拖曳旋轉 · 捲動縮放' : 'Drag to rotate · Scroll to zoom'}
                </div>
              )}
            </div>
            {sheetOptions && !assembled && (
              <div className={styles.sheets}>
                {sheetOptions.length > 3 ? (
                  <Select
                    aria-label={locale ? '預覽板材' : 'Preview sheet'}
                    onChange={setSheet}
                    options={sheetOptions}
                    value={index}
                  />
                ) : (
                  <Segmented onChange={setSheet} options={sheetOptions} value={index} />
                )}
              </div>
            )}
            {display && paths && (
              <div className={styles.legend}>
                {display.engrave.length > 0 && <span>{r.engrave}</span>}
                {display.score && <span className={styles.score}>{lang.project_templates.operations.score}</span>}
                <span className={styles.cut}>{r.cut}</span>
              </div>
            )}
            <div className={styles.tip}>
              <BulbOutlined aria-hidden />
              <span>
                {project.instructions && feedback
                  ? feedback[locale]
                  : assembled
                    ? locale
                      ? '拖曳旋轉，捲動縮放。匯入後可在「預覽」中的「組裝實驗室」調整零件。'
                      : 'Drag to rotate and scroll to zoom. After import, open Preview → Assembly Lab to adjust the parts.'
                    : feedback
                      ? feedback[locale]
                      : project.tip[locale]}
              </span>
            </div>
            {instructions && (
              <details className={styles.guide}>
                <summary>
                  <ReadOutlined aria-hidden />
                  {locale ? '組裝步驟' : 'Assembly steps'}
                  <span className={styles.count}>{instructions.length}</span>
                  <DownOutlined aria-hidden />
                </summary>
                <div
                  aria-label={locale ? '組裝步驟' : 'Assembly steps'}
                  key={construction ? `${title}-${values.construction}` : title}
                  role="region"
                  tabIndex={0}
                >
                  <ol>
                    {instructions.map((step) => (
                      <li key={step[0]}>{step[locale]}</li>
                    ))}
                  </ol>
                  {project.id !== 'G54' && <p>{project.tip[locale]}</p>}
                </div>
              </details>
            )}
          </div>
        }
        settingsRef={settings}
      >
        {project.text && (
          <>
            <GeneratorField
              error={invalid.has('text') ? textError : undefined}
              hint={maxLines > 1 && !invalid.has('text') ? limit : undefined}
              id="project-text"
              label={project.text.label[locale]}
            >
              {(control) =>
                maxLines > 1 ? (
                  <Input.TextArea
                    {...control}
                    autoSize={{ maxRows: isMobile ? 3 : 5, minRows: 2 }}
                    disabled={busy}
                    onChange={(e) => update({ text: e.target.value })}
                    value={form.text}
                  />
                ) : (
                  <Input
                    {...control}
                    disabled={busy}
                    onChange={(e) => update({ text: e.target.value })}
                    value={form.text}
                  />
                )
              }
            </GeneratorField>
            <FontField
              id="project-font"
              includeBundled
              issue={fontIssue}
              onChange={(font) => update({ font })}
              onRetry={() => update({})}
              value={form.font}
            />
          </>
        )}
        {isPrint && <PrintPreview disabled={busy} locale={locale} onChange={setPhoto} />}
        {frame && (
          <div className={styles.photo}>
            <Button disabled={busy} onClick={() => update({ dimensions: { ...form.dimensions, ...frame.dimensions } })}>
              {locale ? '帶入上次相框尺寸' : 'Use last frame size'}
            </Button>
            <small>
              {mm(frame.outerWidth)} × {mm(frame.outerHeight)} × {frame.thickness} mm ·{' '}
              {locale ? '不含膠層，請核對實測厚度。' : 'Excludes glue. Check the actual thickness.'}
            </small>
          </div>
        )}
        {project.presets && (
          <div aria-label={locale ? '快速設定' : 'Quick settings'} className={styles.presets} role="group">
            <span>{locale ? '快速設定' : 'Quick settings'}</span>
            {project.presets.map((preset) => {
              const entries = Object.entries(preset.values);
              const active = entries.every(([key, value]) => values[key] === value);

              return (
                <Button
                  aria-pressed={active}
                  disabled={busy}
                  key={preset.label[0]}
                  onClick={() =>
                    update({
                      dimensions: {
                        ...form.dimensions,
                        ...Object.fromEntries(entries.map(([key, v]) => [key, String(v)])),
                      },
                    })
                  }
                >
                  {preset.label[locale]}
                </Button>
              );
            })}
          </div>
        )}
        {styleField && (
          <StylePicker
            disabled={busy}
            field={styleField}
            layered={project.id === 'G55' && !!values.construction}
            locale={locale}
            onChange={(value) => update({ dimensions: selectStyle(project, form, styleField, value) })}
            onRestoreSizes={
              form.overrides?.length
                ? () => {
                    update({
                      dimensions: selectStyle(project, form, styleField, form.dimensions[styleField.key], true),
                      overrides: [],
                    });
                  }
                : undefined
            }
            project={project}
            value={form.dimensions[styleField.key]}
          />
        )}
        {construction && (
          <ConstructionPicker
            disabled={busy}
            field={construction}
            locale={locale}
            onChange={(value) => update({ dimensions: { ...form.dimensions, construction: value } })}
            value={form.dimensions.construction}
          />
        )}
        <div className={styles.sizes}>{visible.slice(0, splitAt).map(renderField)}</div>
        {splitAt < visible.length && (
          <div className={classNames(styles.sizes, styles.folds)}>{visible.slice(splitAt).map(renderField)}</div>
        )}
        {project.id === 'G51' && build && Math.abs(build.heightMm - values.width) > 1e-6 && !tooBig && (
          <span className={styles.notice} role="status">
            {locale ? '已旋轉 90° 以放入工作區，實際尺寸不變。' : 'Rotated 90° to fit the work area at full size.'}
          </span>
        )}
        {pages && (
          <span className={styles.notice}>
            {locale
              ? `共 ${pages.length} 板，匯入後只顯示第一板。換板時請只開啟同板號的雕刻和切割圖層。`
              : `${pages.length} sheets. Only sheet 1 is visible on import. Enable only the engraving and cut layers for the same sheet number.`}
          </span>
        )}
        {tooBig && (
          <span className={styles.error} role="alert">
            {r.errors.exceeds_work_area} ({mm(area.width / SCENE_PER_MM)} × {mm(area.height / SCENE_PER_MM)} mm)
          </span>
        )}
        {(failed || error === 'failed') && (
          <span className={styles.error} role="alert">
            {failed ? r.errors.import_failed : r.errors.build_failed}
            <Button onClick={failed ? insert : () => update({})} type="link">
              {r.retry}
            </Button>
          </span>
        )}
        <span aria-live="polite" className={styles.status}>
          {busy ? r.importing : !result ? r.updating_preview : error === 'fit' ? fitMessage : size}
        </span>
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
}
