import { match } from 'ts-pattern';
import { create } from 'zustand';

import { useCameraPreviewStore } from '@core/app/stores/cameraPreview';

import type {
  CompletionStatus,
  GuideMachine,
  GuideMode,
  GuideStep,
  OpenFirstProjectGuideOptions,
  StarterPack,
  StarterStatus,
} from './types';
import { getDocumentName, isPristineDocument, isStarterDocument } from './utils/document';
import { isAbortError, StarterTargetChangedError } from './utils/errors';
import { loadStarter } from './utils/loadStarter';
import { getApprovedPack } from './utils/packs';
import type { StarterScene } from './utils/scene';
import { compareStarterScene, readStarterScene, verifyStarterScene } from './utils/scene';

/** The numbered pages, in order; "Step n of 7" counts these in both editions */
export const NUMBERED_STEPS = [
  'project',
  'example',
  'focus',
  'place',
  'review',
  'attend',
  'inspect',
] as const satisfies ReadonlyArray<GuideStep>;

export type NumberedStep = (typeof NUMBERED_STEPS)[number];

/**
 * Whether the canvas background holds a photo taken since `since` (ms): an actual capture drawn by
 * the ordinary Camera Preview, not a photo of unknown age, a recomposite or a changed opacity
 */
export const hasPhotoSince = (since: null | number): boolean => {
  const photo = useCameraPreviewStore.getState().previewPhotoTime;

  return since !== null && typeof photo === 'object' && photo.last >= since;
};

interface GuideState {
  /** bumped on every open and close: late results of an earlier attempt are dropped */
  attempt: number;
  completion: CompletionStatus;
  isCollapsed: boolean;
  /** Check your piece: the operator said the result looks different, so the recovery shows */
  isDifferent: boolean;
  /** the operator confirmed focusing on this blank */
  isFocused: boolean;
  isOpen: boolean;
  /** physical edition: the bound machine is not the editor's live target, so machine steps wait */
  isPaused: boolean;
  /** the operator confirmed the placement on a photo taken after focusing */
  isPlaced: boolean;
  machine: GuideMachine | null;
  mode: GuideMode;
  /** shown once: the machine or the project changed under the attempt; no photo since focusing */
  notice: 'changed' | 'photo' | null;
  onBackToChecklist: (() => void) | null;
  onComplete: (() => Promise<unknown> | unknown) | null;
  /** the element focused when the guide opened; focus goes back there when it closes */
  opener: HTMLElement | null;
  pack: null | StarterPack;
  /** a raster starter's position when its placement was confirmed; moving it again needs a new check */
  placedAt: null | StarterScene['position'];
  /** when focusing was confirmed (ms): the placement needs a photo taken after it */
  placementSince: null | number;
  /** While it engraves: the operator said the job stopped or they are unsure, so the recovery shows */
  runReport: 'stopped' | null;
  starter: StarterStatus;
  /** the document's name when the example was loaded or recognised: the example's own document */
  starterName: null | string;
  /** a raster starter's scene when it was loaded or recognised: the job, wherever the picture is moved */
  starterScene: null | StarterScene;
  step: GuideStep;
}

interface GuideActions {
  back: () => void;
  cancelStarter: () => void;
  /**
   * physical edition, after a committed edit: a changed job sends the attempt back to Open the
   * example (with a one-tap restore); a picture moved after its placement was confirmed back to Place
   * the image; an edit that brings the example back (Undo) is recognised again
   */
  checkEdits: () => void;
  close: () => void;
  /**
   * Focus: the operator says the wood is focused (the page's main button). Starts a new placement
   * session, so the placement needs a photo taken after it, and moves on to Place the image.
   */
  confirmFocus: () => void;
  confirmMade: () => Promise<void>;
  /** Place the image: needs a photo taken since focusing; keeps the position it confirms */
  confirmPlacement: () => void;
  /** Check your piece: the result looks different; shows the recovery and a new attempt */
  markDifferent: () => void;
  /** Place the image (or later): the blank moved, so focus and placement are done again */
  moved: () => void;
  /** Try again with a fresh blank: back to focusing, every later confirmation cleared */
  newAttempt: () => void;
  next: () => void;
  open: (
    options: OpenFirstProjectGuideOptions,
    env: {
      isMobile: boolean;
      /** a make request only: the machine is the editor's selected, discovered target right now */
      isTargetLive: boolean;
      opener: HTMLElement | null;
    },
  ) => void;
  /** Open the example image: loads it into a new project, or takes the example already on the canvas */
  openStarter: () => Promise<void>;
  /**
   * The canvas already holds this pack's example, maybe moved (an earlier attempt, or an edit taken
   * back): the attempt takes it as its starter. Resolves whether it did.
   */
  recogniseStarter: () => Promise<boolean>;
  /** While it engraves: what the operator says the Dashboard shows for this example */
  report: (answer: 'finished' | 'stopped') => void;
  /** The example was changed by an edit: load it again over its own document, as one undo step */
  restoreStarter: () => Promise<void>;
  retryCompletion: () => Promise<void>;
  setCollapsed: (isCollapsed: boolean) => void;
  /** physical edition: whether the bound machine is the editor's selected, discovered machine */
  setTargetLive: (isLive: boolean) => void;
  /**
   * Start the job: checks the attempt, then moves to While it engraves. Nothing here starts a job;
   * the operator does, with Go and the Dashboard's Start Job.
   */
  startRun: () => boolean;
  /**
   * The physical edition becomes the reading edition (the window narrowed to phone width): a load in
   * progress is canceled, the completion is dropped, the project stays as it is. Making again needs
   * a new, explicit Engrave the example.
   */
  toReading: () => void;
}

/** the physical confirmations, each level clearing the ones after it */
const runConfirmations = { isDifferent: false, runReport: null } as const;
const placementConfirmations = { ...runConfirmations, isPlaced: false, placedAt: null } as const;
const focusConfirmations = { ...placementConfirmations, isFocused: false, placementSince: null } as const;

const attemptState = {
  ...focusConfirmations,
  completion: 'idle',
  isCollapsed: false,
  isPaused: false,
  notice: null,
  starter: 'idle',
  starterName: null,
  starterScene: null,
  step: 'project',
} as const satisfies Partial<GuideState>;

let loadController: AbortController | null = null;

const abortLoading = () => {
  loadController?.abort();
  loadController = null;
};

const stepIndex = (step: GuideStep) => NUMBERED_STEPS.indexOf(step as NumberedStep);

export const useFirstProjectGuideStore = create<GuideActions & GuideState>((set, get) => {
  const isMaking = (...steps: GuideStep[]) => {
    const { isOpen, mode, step } = get();

    return isOpen && mode === 'physical' && steps.includes(step);
  };

  /**
   * How the canvas compares with this attempt's starter: the same job in the same place, only moved,
   * or not the starter (another document, other layers, or for a raster pack another picture,
   * setting or document mode). A raster starter is its scene alone: saving or renaming the document,
   * a preview photo, ending the preview or the guide closing and opening never change it.
   */
  const compareStarter = (): 'job' | 'position' | 'same' => {
    const { pack, placedAt, starterName, starterScene } = get();

    if (!pack) return 'job';

    if (!pack.artwork) return isStarterDocument(pack, starterName) ? 'same' : 'job';

    if (!starterScene) return 'job';

    const change = compareStarterScene(pack, starterScene);

    if (change === 'job' || !placedAt) return change;

    // the baseline for the position is where the placement was confirmed
    return compareStarterScene(pack, { ...starterScene, position: placedAt });
  };

  const isStillStarter = () => compareStarter() !== 'job';

  /** the open document is the one the example was loaded or recognised in (not another file) */
  const isOwnDocument = () => {
    const { starterName } = get();

    return !!starterName && getDocumentName() === starterName;
  };

  /**
   * Something changed under the attempt; the completion action is gone until the steps are done
   * again, and the first page that needs doing again is next:
   * - `document`: another job on the canvas, so the example again (one tap when it is still the
   *   example's own document) and every check after it;
   * - `machine`: the machine was away, so focus, placement and the rest again (the example stays);
   * - `position`: the picture moved after its placement was confirmed, so the placement again.
   */
  const invalidate = (reason: 'document' | 'machine' | 'position') => {
    const { pack, starter, step } = get();

    if (step === 'success') return;

    if (reason === 'position') {
      set({ ...placementConfirmations, completion: 'idle', notice: 'changed', step: 'place' });

      return;
    }

    if (starter === 'loading') abortLoading();

    if (reason === 'machine' && starter === 'loaded' && isStillStarter()) {
      set({
        ...focusConfirmations,
        completion: 'idle',
        notice: 'changed',
        step: stepIndex(step) > stepIndex('focus') ? 'focus' : step,
      });

      return;
    }

    const canRestore = !!pack?.artwork && starter === 'loaded' && isOwnDocument();

    set({
      ...focusConfirmations,
      completion: 'idle',
      notice: 'changed',
      starter: canRestore ? 'changed' : 'idle',
      starterName: canRestore ? get().starterName : null,
      starterScene: null,
      step: step === 'project' ? 'project' : 'example',
    });
  };

  const goTo = (step: GuideStep) => set({ notice: null, step });

  /** loads the pack: into a new project, or (`replace`) over the example's own changed document */
  const load = async ({ replace }: { replace: boolean }) => {
    const { attempt, pack } = get();

    if (!pack) return;

    const controller = new AbortController();
    const isCurrent = () => get().attempt === attempt && loadController === controller;
    const isTargetDocument = replace ? isOwnDocument : isPristineDocument;

    loadController = controller;
    set({ notice: null, starter: 'loading' });

    try {
      const { name, scene } = await loadStarter(pack, {
        canImport: () => isCurrent() && !get().isPaused && isTargetDocument(),
        isCurrent: () => isCurrent() && !get().isPaused,
        signal: controller.signal,
      });

      if (isCurrent()) set({ starter: 'loaded', starterName: name, starterScene: scene });
    } catch (error) {
      if (!isCurrent()) return;

      if (isAbortError(error)) {
        set({ starter: replace ? 'changed' : 'idle' });
      } else if (error instanceof StarterTargetChangedError) {
        set({ notice: 'changed', starter: 'idle' });
      } else {
        console.error('First project guide: the starter could not be loaded', error);
        set({ starter: 'failed' });
      }
    } finally {
      if (loadController === controller) loadController = null;
    }
  };

  const saveCompletion = async () => {
    const { attempt, onComplete } = get();

    if (!onComplete) {
      set({ completion: 'idle', step: 'success' });

      return;
    }

    set({ completion: 'saving', step: 'success' });

    try {
      await onComplete();

      if (get().attempt === attempt) set({ completion: 'saved' });
    } catch (error) {
      console.error('First project guide: the checklist could not save the test engraving', error);

      if (get().attempt === attempt) set({ completion: 'failed' });
    }
  };

  return {
    ...attemptState,
    attempt: 0,
    back: () => {
      const { mode, step } = get();
      const previous = match<GuideStep, GuideStep>(step)
        .with('example', () => 'project')
        .with('focus', () => 'example')
        .with('place', () => 'focus')
        .with('review', () => 'place')
        // the job has not been started yet after all
        .with('attend', () => 'review')
        .with('inspect', () => 'attend')
        .with('project', 'success', () => step)
        .exhaustive();

      if (previous === step) return;

      if (mode === 'physical' && step === 'attend') set({ ...runConfirmations, notice: null, step: previous });
      else goTo(previous);
    },
    // the load itself reports the cancel
    cancelStarter: () => loadController?.abort(),
    checkEdits: () => {
      const { isOpen, isPlaced, mode, starter, step } = get();

      if (!isOpen || mode !== 'physical' || step === 'success') return;

      // an Undo (or any edit) that brings the example back as it was
      if (starter === 'changed') {
        void get().recogniseStarter();

        return;
      }

      if (!isMaking('focus', 'place', 'review', 'attend') || starter !== 'loaded') return;

      const change = compareStarter();

      if (change === 'job') invalidate('document');
      else if (change === 'position' && isPlaced && isMaking('review', 'attend')) invalidate('position');
    },
    close: () => {
      abortLoading();
      set({ attempt: get().attempt + 1, isOpen: false });
    },
    confirmFocus: () => {
      if (!isMaking('focus') || get().isPaused || get().starter !== 'loaded') return;

      // a new placement session: the photo has to be taken after this
      set({ ...placementConfirmations, isFocused: true, notice: null, placementSince: Date.now(), step: 'place' });
    },
    confirmMade: async () => {
      const { completion, isPaused } = get();

      if (!isMaking('inspect') || isPaused || completion === 'saving') return;

      if (!isStillStarter()) {
        invalidate('document');

        return;
      }

      await saveCompletion();
    },
    confirmPlacement: () => {
      const { isPaused, pack, placementSince } = get();

      if (!isMaking('place') || isPaused) return;

      if (!isStillStarter()) {
        invalidate('document');

        return;
      }

      if (!hasPhotoSince(placementSince)) {
        set({ notice: 'photo' });

        return;
      }

      const placedAt = pack?.artwork ? (readStarterScene(pack)?.position ?? null) : null;

      set({ ...runConfirmations, isPlaced: true, notice: null, placedAt, step: 'review' });
    },
    isOpen: false,
    machine: null,
    markDifferent: () => {
      if (isMaking('inspect')) set({ isDifferent: true });
    },
    mode: 'reading',
    moved: () => {
      if (isMaking('place', 'review')) set({ ...focusConfirmations, notice: null, step: 'focus' });
    },
    newAttempt: () => {
      if (!isMaking('attend', 'inspect')) return;

      if (!isStillStarter()) {
        invalidate('document');

        return;
      }

      // a fresh blank: lay it down and focus again, then place and start
      set({ ...focusConfirmations, completion: 'idle', notice: null, step: 'focus' });
    },
    next: () => {
      const { isFocused, isPaused, mode, starter, step } = get();
      const isReading = mode === 'reading';
      const following = match<GuideStep, GuideStep | null>(step)
        .with('project', () => 'example')
        .with('example', () => (isReading || (starter === 'loaded' && !isPaused) ? 'focus' : null))
        .with('focus', () => (isReading || (isFocused && !isPaused) ? 'place' : null))
        // the physical edition moves on with its own buttons, which check the canvas first
        .with('place', () => (isReading ? 'review' : null))
        .with('review', () => (isReading ? 'attend' : null))
        .with('attend', () => (isReading ? 'inspect' : null))
        .with('inspect', 'success', () => null)
        .exhaustive();

      if (following) goTo(following);
    },
    onBackToChecklist: null,
    onComplete: null,
    open: (options, { isMobile, isTargetLive, opener }) => {
      abortLoading();

      const machine = options.machine ?? null;
      const intent = options.intent ?? (options.onComplete ? 'make' : 'read');
      // making needs all of it at once, or the guide reads: an approved pack for this exact model, a
      // computer or tablet (phones only read), the machine live as the editor's target, and the
      // checklist's completion to report to
      const canMake = intent === 'make' && !!machine && !isMobile && isTargetLive && !!options.onComplete;
      const pack = canMake ? getApprovedPack(machine.model) : null;

      set({
        ...attemptState,
        attempt: get().attempt + 1,
        isOpen: true,
        machine,
        mode: pack ? 'physical' : 'reading',
        onBackToChecklist: options.onBackToChecklist ?? null,
        // reading never records anything
        onComplete: pack ? (options.onComplete ?? null) : null,
        opener,
        pack,
      });

      // the example may already be on the canvas, from an earlier attempt: no second import needed
      if (pack) void get().recogniseStarter();
    },
    opener: null,
    openStarter: async () => {
      const { isPaused, mode, pack, starter } = get();

      if (mode !== 'physical' || !pack || isPaused || starter === 'loading' || starter === 'loaded') return;

      if (starter === 'changed') {
        await get().restoreStarter();

        return;
      }

      // the starter never replaces other work: anything but a new project or the example itself stays
      if (!isPristineDocument()) {
        if (!(await get().recogniseStarter()) && get().starter !== 'loaded') {
          set({ notice: null, starter: 'needs-new-project' });
        }

        return;
      }

      await load({ replace: false });
    },
    pack: null,
    placedAt: null,
    placementSince: null,
    recogniseStarter: async () => {
      const { attempt, pack } = get();

      if (!pack?.artwork) return false;

      let scene: Awaited<ReturnType<typeof verifyStarterScene>> = null;

      try {
        scene = await verifyStarterScene(pack);
      } catch (error) {
        // a canvas the check cannot read is simply not the example
        console.error('First project guide: could not check the canvas for the example', error);
      }

      const { isOpen, mode, starter } = get();

      if (!scene || get().attempt !== attempt || !isOpen || mode !== 'physical' || starter === 'loaded') return false;

      if (starter === 'loading') return false;

      set({
        notice: null,
        starter: 'loaded',
        starterName: getDocumentName(),
        starterScene: scene,
      });

      return true;
    },
    report: (answer) => {
      if (!isMaking('attend')) return;

      match(answer)
        // a finished job is the operator's word, and only for the machine that is still in reach
        .with('finished', () => {
          if (!get().isPaused) set({ notice: null, runReport: null, step: 'inspect' });
        })
        .with('stopped', () => set({ runReport: 'stopped' }))
        .exhaustive();
    },
    restoreStarter: async () => {
      const { isPaused, mode, starter } = get();

      if (mode !== 'physical' || isPaused || starter !== 'changed') return;

      if (!isOwnDocument()) {
        set({ notice: null, starter: 'needs-new-project', starterName: null });

        return;
      }

      await load({ replace: true });
    },
    retryCompletion: async () => {
      if (get().completion === 'failed') await saveCompletion();
    },
    runReport: null,
    setCollapsed: (isCollapsed) => set({ isCollapsed }),

    setTargetLive: (isLive) => {
      const { isOpen, isPaused, mode, step } = get();

      if (!isOpen || mode !== 'physical' || step === 'success') return;

      if (!isLive) {
        if (!isPaused) set({ isPaused: true });

        return;
      }

      if (!isPaused) return;

      set({ isPaused: false });

      // after the hand-off a job may be running: the machine coming back confirms nothing and resends
      // nothing, the operator answers from the Dashboard as before
      if (step === 'attend' || step === 'inspect') return;

      // back again before a run: focus and placement are checked again
      if (stepIndex(step) > stepIndex('focus') || get().isFocused) invalidate('machine');
    },
    startRun: () => {
      const { isPaused } = get();

      if (!isMaking('review') || isPaused) return false;

      const change = compareStarter();

      if (change !== 'same') {
        invalidate(change === 'job' ? 'document' : 'position');

        return false;
      }

      set({ ...runConfirmations, notice: null, step: 'attend' });

      return true;
    },
    toReading: () => {
      const { isOpen, mode, step } = get();

      if (!isOpen || mode !== 'physical' || step === 'success') return;

      abortLoading();
      set({
        ...focusConfirmations,
        attempt: get().attempt + 1,
        completion: 'idle',
        isPaused: false,
        mode: 'reading',
        notice: null,
        onComplete: null,
        pack: null,
        starter: 'idle',
        starterName: null,
        starterScene: null,
        step,
      });
    },
  };
});
