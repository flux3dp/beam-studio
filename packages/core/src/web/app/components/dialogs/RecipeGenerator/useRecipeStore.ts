import { funnel } from 'remeda';
import { create } from 'zustand';

import type { BuildOutcome } from './builders/buildRecipe';
import { buildRecipe } from './builders/buildRecipe';
import { BUILD_QUIET_MS } from './constants';
import { RECIPES } from './recipes';
import type { IssueMap, RecipeBuild, RecipeForms, RecipeId } from './types';

/** What the dialog is waiting for */
export type BuildStage = 'font' | 'preview';

export interface RecipeState<R extends RecipeId> {
  /** A build of the current revision failed unexpectedly; Retry builds it again */
  buildFailed: boolean;
  form: RecipeForms[R];
  /** Problems of the current revision, by field */
  issues: IssueMap;
  /** The form as it was when the dialog opened: closing asks before dropping later changes */
  openedForm: RecipeForms[R];
  /** The newest successful build; it is a previous preview when its revision is not the form's */
  result: null | { build: RecipeBuild; revision: number };
  /** Bumped on every change of the form */
  revision: number;
  /** A build of the current revision is scheduled or running */
  stage: BuildStage | null;
}

export interface RecipeActions<R extends RecipeId> {
  /** Drops the session: a build still running can no longer publish */
  close: () => void;
  /** Starts a session on `form` and builds it at once */
  open: (form: RecipeForms[R]) => void;
  /** Back to the factory defaults; remembered settings are not touched */
  reset: () => void;
  /** Builds the current form again, e.g. after a font failed to download */
  retry: () => void;
  /** Changes some fields; the preview follows after a short quiet time */
  update: (patch: Partial<RecipeForms[R]>) => void;
}

export type RecipeStore<R extends RecipeId> = RecipeActions<R> & RecipeState<R>;

/** The build an import may commit: the newest one, only when it matches the form and nothing is pending */
export const selectReadyBuild = <R extends RecipeId>(state: RecipeState<R>): null | RecipeBuild =>
  state.stage === null &&
  !state.buildFailed &&
  Object.keys(state.issues).length === 0 &&
  state.result?.revision === state.revision
    ? state.result.build
    : null;

export const createRecipeStore = <R extends RecipeId>(recipe: R) => {
  const definition = RECIPES[recipe];

  return create<RecipeStore<R>>()((set, get) => {
    // Never rewound, not even by close(): a revision from an earlier session can never match a later one
    let revisionCounter = 0;

    const build = async (): Promise<void> => {
      const { form, revision } = get();
      const parsed = definition.parse(form);
      const isCurrent = () => get().revision === revision;

      if (!parsed.ok) return;

      let outcome: BuildOutcome;

      try {
        outcome = await buildRecipe(recipe, parsed.values, {
          onLoadingFont: () => {
            if (isCurrent()) set({ stage: 'font' });
          },
        });
      } catch (error) {
        console.error(`Failed to build the ${recipe}:`, error);

        if (isCurrent()) set({ buildFailed: true, stage: null });

        return;
      }

      // a later edit, a reset or closing the dialog supersedes this build
      if (!isCurrent()) return;

      if (outcome.ok === true) {
        set({ buildFailed: false, issues: {}, result: { build: outcome.build, revision }, stage: null });
      } else {
        set({ issues: outcome.issues, stage: null });
      }
    };

    // typing arrives faster than a build runs: rebuild once the input settles
    const scheduledBuild = funnel(() => void build(), { minQuietPeriodMs: BUILD_QUIET_MS });

    const setForm = (form: RecipeForms[R], { immediate }: { immediate: boolean }): void => {
      const parsed = definition.parse(form);

      revisionCounter += 1;
      scheduledBuild.cancel();
      set({
        buildFailed: false,
        form,
        issues: parsed.ok === true ? {} : parsed.issues,
        revision: revisionCounter,
        stage: parsed.ok ? 'preview' : null,
      });

      if (!parsed.ok) return;

      if (immediate) void build();
      else scheduledBuild.call();
    };

    const defaults = definition.getDefaults();

    return {
      buildFailed: false,
      close: () => {
        revisionCounter += 1;
        scheduledBuild.cancel();
        set({ buildFailed: false, issues: {}, result: null, revision: revisionCounter, stage: null });
      },
      form: defaults,
      issues: {},
      open: (form) => {
        set({ openedForm: form, result: null });
        setForm(form, { immediate: true });
      },
      openedForm: defaults,
      reset: () => setForm(definition.getDefaults(), { immediate: true }),
      result: null,
      retry: () => setForm(get().form, { immediate: true }),
      revision: 0,
      stage: null,
      update: (patch) => setForm({ ...get().form, ...patch }, { immediate: false }),
    };
  });
};

export const useCoasterStore = createRecipeStore('coaster');
export const useNameplateStore = createRecipeStore('nameplate');

export type RecipeStoreHook<R extends RecipeId> = ReturnType<typeof createRecipeStore<R>>;

const recipeStores = { coaster: useCoasterStore, nameplate: useNameplateStore } as const;

/** The store of one recipe, typed for it */
export const getRecipeStore = <R extends RecipeId>(recipe: R): RecipeStoreHook<R> =>
  recipeStores[recipe] as unknown as RecipeStoreHook<R>;
