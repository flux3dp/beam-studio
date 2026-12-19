import type { SyntheticEvent } from 'react';
import React, { useEffect, useRef, useState } from 'react';

import { Alert, Button } from 'antd';
import { match, P } from 'ts-pattern';

import alertCaller from '@core/app/actions/alert-caller';
import GeneratorDialog, { GeneratorWorkspace } from '@core/app/components/Generators/GeneratorDialog';
import GeneratorFooter from '@core/app/components/Generators/GeneratorFooter';
import GeneratorTitle from '@core/app/components/Generators/GeneratorTitle';
import { isSameSettings, rememberSettings } from '@core/app/components/Generators/rememberedSettings';
import ResetToDefaultButton from '@core/app/components/Generators/ResetToDefaultButton';
import useI18n from '@core/helpers/useI18n';

import CoasterFields from './components/CoasterFields';
import Frames from './components/Frames';
import { getIssueMessage } from './components/issueMessage';
import NameplateFields from './components/NameplateFields';
import Preview from './components/Preview';
import { SCENE_PER_MM } from './constants';
import { importRecipeBuild } from './exportToCanvas';
import { focusFirstField } from './focus';
import styles from './RecipeGenerator.module.scss';
import { RECIPES } from './recipes';
import type { RecipeId } from './types';
import { getRecipeStore, selectReadyBuild } from './useRecipeStore';
import useWorkareaSize from './useWorkareaSize';

type ImportState = 'failed' | 'idle' | 'importing';

export const DISCARD_ALERT_ID = 'recipe-generator-discard';

interface RecipeGeneratorProps<R extends RecipeId> {
  onClose: () => void;
  recipe: R;
}

/** Esc that only ends an IME composition must not close the dialog */
const isImeEscape = (event?: SyntheticEvent): boolean => {
  const native = event?.nativeEvent as KeyboardEvent | undefined;

  return Boolean(native?.isComposing);
};

/**
 * The shell shared by the coaster and nameplate recipes: a preview of the exact build, the recipe's
 * fields, Reset / Cancel / Import. Nothing touches the canvas before Import; Import is offered only for
 * the newest valid build that fits the work area at 1:1.
 */
const RecipeGenerator = <R extends RecipeId>({ onClose, recipe }: RecipeGeneratorProps<R>): React.JSX.Element => {
  const lang = useI18n();
  const { generators: tGenerators, recipe_generator: t } = lang;
  const useStore = getRecipeStore(recipe);
  const definition = RECIPES[recipe];
  const form = useStore((s) => s.form);
  const openedForm = useStore((s) => s.openedForm);
  const issue = useStore((s) => Object.values(s.issues)[0]);
  const result = useStore((s) => s.result);
  const revision = useStore((s) => s.revision);
  const stage = useStore((s) => s.stage);
  const buildFailed = useStore((s) => s.buildFailed);
  const readyBuild = useStore(selectReadyBuild);
  const [editingTrim, setEditingTrim] = useState(false);
  const update = useStore((s) => s.update);
  const reset = useStore((s) => s.reset);
  const retry = useStore((s) => s.retry);
  const [importState, setImportState] = useState<ImportState>('idle');
  const containerRef = useRef<HTMLDivElement>(null);
  const importingRef = useRef(false);
  const workarea = useWorkareaSize();
  const isImporting = importState === 'importing';
  const dimensions = definition.getDimensions(form);
  const exceedsWorkArea =
    dimensions !== null &&
    (dimensions.widthMm * SCENE_PER_MM > workarea.width + 1e-6 ||
      dimensions.heightMm * SCENE_PER_MM > workarea.height + 1e-6);
  const canImport = readyBuild !== null && !exceedsWorkArea && !isImporting;
  const title = tGenerators[`${recipe}_generator`];
  const status = match({ isImporting, stage })
    .with({ isImporting: true }, () => t.importing)
    .with({ stage: 'font' }, () => t.loading_font)
    .with({ stage: 'preview' }, () => t.updating_preview)
    .with({ stage: P.nullish }, () => null)
    .exhaustive();

  // a failed import's message goes once the user changes the design
  useEffect(() => {
    setImportState((state) => (state === 'failed' ? 'idle' : state));
  }, [revision]);

  // Cancel, Close and Esc leave at once when nothing changed since opening, otherwise they ask first
  const requestClose = (event?: SyntheticEvent): void => {
    if (isImporting || isImeEscape(event)) return;

    if (isSameSettings(form, openedForm)) {
      onClose();

      return;
    }

    alertCaller.popUp({
      buttons: [
        { autoFocus: true, isDismiss: true, label: lang.image_edit_panel.keep_editing, type: 'primary' },
        { label: lang.image_edit_panel.discard, onClick: onClose },
      ],
      id: DISCARD_ALERT_ID,
      message: t.discard_confirm,
    });
  };

  const toggleTrim = () => {
    setEditingTrim(!editingTrim);
    requestAnimationFrame(() => {
      const panel = containerRef.current;

      if (!panel) return;

      panel.scrollTop = 0;
      panel.querySelector<HTMLButtonElement>(editingTrim ? '#recipe-edit-trim' : '#recipe-trim-back')?.focus();
    });
  };

  const handleImport = async (): Promise<void> => {
    const build = selectReadyBuild(useStore.getState());

    // the ref also stops a second click that lands before the state update renders
    if (!build || exceedsWorkArea || importingRef.current) return;

    importingRef.current = true;
    setImportState('importing');

    try {
      // false: another generator is importing right now; nothing happened
      const imported = await importRecipeBuild(recipe, build);

      if (!imported) {
        setImportState('idle');

        return;
      }

      rememberSettings(recipe, useStore.getState().form);
      onClose();
    } catch (error) {
      console.error(`Failed to import the ${recipe}:`, error);
      setImportState('failed');
    } finally {
      importingRef.current = false;
    }
  };

  return (
    <GeneratorDialog
      afterOpenChange={(open) => {
        if (open) focusFirstField(containerRef.current);
      }}
      className={styles.recipe}
      closable={!isImporting}
      footer={
        <GeneratorFooter
          reset={
            !editingTrim && (
              <ResetToDefaultButton
                disabled={isImporting || isSameSettings(form, definition.getDefaults())}
                onReset={reset}
              />
            )
          }
        >
          <Button disabled={isImporting} onClick={() => requestClose()}>
            {lang.global.cancel}
          </Button>
          <Button disabled={!canImport} loading={isImporting} onClick={handleImport} type="primary">
            {tGenerators.general.import_to_canvas}
          </Button>
        </GeneratorFooter>
      }
      maskClosable={false}
      onCancel={requestClose}
      open
      recenterOnResize
      title={<GeneratorTitle id={recipe} />}
    >
      <GeneratorWorkspace
        data-editing-trim={editingTrim}
        data-recipe-generator={recipe}
        onKeyDown={(event) => {
          if (editingTrim && event.key === 'Escape' && !isImeEscape(event)) {
            event.stopPropagation();
            toggleTrim();
          }
        }}
        preview={
          <Preview
            build={result?.build ?? null}
            coaster={'shape' in form ? form : undefined}
            decorated={Boolean(form.trim?.accent || form.frame)}
            dimensions={dimensions}
            editingTrim={editingTrim}
            isStale={result !== null && result.revision !== revision && stage === null}
            onResize={(size) => update({ ...form, size: String(size) })}
            status={status}
            subject={title}
          />
        }
        settingsRef={containerRef}
      >
        {!editingTrim && (recipe === 'coaster' ? <CoasterFields /> : <NameplateFields />)}
        <Frames
          coaster={'shape' in form ? form.shape : undefined}
          dimensions={dimensions}
          editing={editingTrim}
          holes={'holes' in form && form.holes === 'pair'}
          onChange={(patch) => update({ ...form, ...patch })}
          onToggle={toggleTrim}
          textInk={result?.build.engrave[0]}
          value={form}
        />
        {editingTrim && issue && (
          <div className={styles.error} role="alert">
            {getIssueMessage(issue, t)}
          </div>
        )}
        {exceedsWorkArea && (
          <div className={styles.error} role="alert">
            {t.errors.exceeds_work_area}
          </div>
        )}
        {buildFailed && (
          <Alert
            action={
              <Button onClick={retry} size="small">
                {t.retry}
              </Button>
            }
            message={t.errors.build_failed}
            showIcon
            type="error"
          />
        )}
        {importState === 'failed' && (
          <Alert
            action={
              <Button onClick={handleImport} size="small">
                {t.retry}
              </Button>
            }
            message={t.errors.import_failed}
            showIcon
            type="error"
          />
        )}
      </GeneratorWorkspace>
    </GeneratorDialog>
  );
};

export default RecipeGenerator;
