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
import { isPristineDocument, isStarterDocument } from './utils/document';
import { isAbortError, StarterTargetChangedError } from './utils/errors';
import { loadStarter } from './utils/loadStarter';
import { getApprovedPack } from './utils/packs';
import type { StarterScene } from './utils/scene';
import { compareStarterScene, readStarterScene } from './utils/scene';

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

/** What the operator says the Dashboard shows after the hand-off to Go (PRD §7, page 6) */
export type RunReport = 'finished' | 'running' | 'stopped' | 'unstarted';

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
  /** the physical edition's first checkbox (stock, head, staying); per attempt, in memory only */
  isAcknowledged: boolean;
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
  /** the final checkbox on Check before starting (placement, bed, exhaust, lid, staying) */
  isReady: boolean;
  machine: GuideMachine | null;
  /** display only: how the checklist names the machine (name · model · address or serial end) */
  machineLabel: null | string;
  mode: GuideMode;
  /**
   * shown once: the machine or the project changed under the attempt; the Go button could not take
   * the hand-off; no photo since focusing
   */
  notice: 'changed' | 'handoff' | 'photo' | null;
  onBackToChecklist: (() => void) | null;
  onComplete: (() => Promise<unknown> | unknown) | null;
  /** the element focused when the guide opened; focus goes back there when it closes */
  opener: HTMLElement | null;
  pack: null | StarterPack;
  /** a raster starter's position when its placement was confirmed; moving it again needs a new check */
  placedAt: null | StarterScene['position'];
  /** when focusing was confirmed (ms): the placement needs a photo taken after it */
  placementSince: null | number;
  /** Stay with the machine: the operator's last answer that keeps the page open */
  runReport: 'running' | 'stopped' | null;
  starter: StarterStatus;
  /** the name the loaded starter document got, to recognize it later in this attempt */
  starterName: null | string;
  /** a raster starter's scene right after the import: the job this attempt reviews, wherever it is moved */
  starterScene: null | StarterScene;
  step: GuideStep;
}

interface GuideActions {
  back: () => void;
  cancelStarter: () => void;
  /**
   * physical edition, after a committed edit: a changed job sends the attempt back to Open the
   * example; a moved picture after its placement was confirmed sends it back to Place the image
   */
  checkEdits: () => void;
  close: () => void;
  confirmMade: () => Promise<void>;
  /** Place the image: needs a photo taken since focusing; keeps the position it confirms */
  confirmPlacement: () => void;
  /** Check your piece: the result looks different; shows the recovery and a new attempt */
  markDifferent: () => void;
  /** Place the image (or later): the blank moved, so focus and placement are done again */
  moved: () => void;
  /** Review a new attempt: back to the first page with every physical confirmation cleared */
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
  openStarter: () => Promise<void>;
  /** Stay with the machine: what the operator says the Dashboard shows for this example */
  report: (answer: RunReport) => void;
  retryCompletion: () => Promise<void>;
  setAcknowledged: (isAcknowledged: boolean) => void;
  setCollapsed: (isCollapsed: boolean) => void;
  /** Focus on the material: confirming starts a new placement session (a new photo is needed) */
  setFocused: (isFocused: boolean) => void;
  setReady: (isReady: boolean) => void;
  /** physical edition: whether the bound machine is the editor's selected, discovered machine */
  setTargetLive: (isLive: boolean) => void;
  /**
   * Check before starting: checks the attempt, then asks `handOff` to move focus to an available Go
   * button; only a successful hand-off leads to Stay with the machine. Nothing here starts a job.
   */
  startRun: (handOff: () => boolean) => boolean;
  /**
   * The physical edition becomes the reading edition (the window narrowed to phone width): a load in
   * progress is canceled, the completion is dropped, the project stays as it is. Making again needs
   * a new, explicit Engrave the example.
   */
  toReading: () => void;
}

/** the physical confirmations from the final check down to the first page, each level clearing the ones after it */
const runConfirmations = { isDifferent: false, isReady: false, runReport: null } as const;
const placementConfirmations = { ...runConfirmations, isPlaced: false, placedAt: null } as const;
const focusConfirmations = { ...placementConfirmations, isFocused: false, placementSince: null } as const;
const allConfirmations = { ...focusConfirmations, isAcknowledged: false } as const;

const attemptState = {
  ...allConfirmations,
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

export const useFirstProjectGuideStore = create<GuideActions & GuideState>((set, get) => {
  const isMaking = (...steps: GuideStep[]) => {
    const { isOpen, mode, step } = get();

    return isOpen && mode === 'physical' && steps.includes(step);
  };

  /**
   * How the document compares with this attempt's starter: still the same job and position, only
   * moved (a raster starter), or not the starter any more (another document, other layers, or for a
   * raster pack another image, setting or document mode)
   */
  const compareStarter = (): 'job' | 'position' | 'same' => {
    const { pack, placedAt, starterName, starterScene } = get();

    if (!pack || !isStarterDocument(pack, starterName)) return 'job';

    if (!pack.artwork) return 'same';

    if (!starterScene) return 'job';

    const change = compareStarterScene(pack, starterScene);

    if (change === 'job' || !placedAt) return change;

    // the baseline for the position is where the placement was confirmed
    return compareStarterScene(pack, { ...starterScene, position: placedAt });
  };

  const isStillStarter = () => compareStarter() !== 'job';

  /**
   * Something changed under the attempt; the completion action is gone until the steps are done
   * again, and the first unchecked page is next:
   * - `document`: another job, so a fresh starter (Open the example) and every check after it;
   * - `machine`: the machine was away, so every confirmation, from the first page on;
   * - `position`: the picture moved after its placement was confirmed, so placement and final check.
   */
  const invalidate = (reason: 'document' | 'machine' | 'position') => {
    const { starter, step } = get();

    if (step === 'success') return;

    if (reason === 'position') {
      set({ ...placementConfirmations, completion: 'idle', notice: 'changed', step: 'place' });

      return;
    }

    if (starter === 'loading') abortLoading();

    const keepsStarter = reason === 'machine' && starter === 'loaded' && isStillStarter();

    set({
      ...(reason === 'machine' ? allConfirmations : focusConfirmations),
      completion: 'idle',
      notice: 'changed',
      starter: keepsStarter ? 'loaded' : 'idle',
      starterName: keepsStarter ? get().starterName : null,
      starterScene: keepsStarter ? get().starterScene : null,
      step: reason === 'machine' || step === 'project' ? 'project' : 'example',
    });
  };

  const goTo = (step: GuideStep) => set({ notice: null, step });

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
        // after the hand-off the way back is the operator's answer on Stay with the machine
        .with('attend', () => (mode === 'reading' ? 'review' : step))
        .with('inspect', () => (mode === 'reading' ? 'attend' : step))
        .with('project', 'success', () => step)
        .exhaustive();

      if (previous !== step) goTo(previous);
    },
    // the load itself reports the cancel and goes back to idle
    cancelStarter: () => loadController?.abort(),
    checkEdits: () => {
      const { isPlaced, starter } = get();

      if (!isMaking('focus', 'place', 'review', 'attend') || starter !== 'loaded') return;

      const change = compareStarter();

      if (change === 'job') invalidate('document');
      else if (change === 'position' && isPlaced && isMaking('review', 'attend')) invalidate('position');
    },
    close: () => {
      abortLoading();
      set({ attempt: get().attempt + 1, isOpen: false });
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
    machineLabel: null,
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
        set({ isAcknowledged: false, step: 'project' });

        return;
      }

      set({ ...allConfirmations, completion: 'idle', notice: null, step: 'project' });
    },
    next: () => {
      const { isAcknowledged, isFocused, isPaused, mode, starter, step } = get();
      const isReading = mode === 'reading';
      const following = match<GuideStep, GuideStep | null>(step)
        .with('project', () => (isReading || isAcknowledged ? 'example' : null))
        .with('example', () => (isReading || (starter === 'loaded' && !isPaused) ? 'focus' : null))
        .with('focus', () => (isReading || (isFocused && !isPaused) ? 'place' : null))
        // the physical edition moves on with its own buttons, which check the document first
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
        machineLabel: options.machineLabel || null,
        mode: pack ? 'physical' : 'reading',
        onBackToChecklist: options.onBackToChecklist ?? null,
        // reading never records anything
        onComplete: pack ? (options.onComplete ?? null) : null,
        opener,
        pack,
      });
    },
    opener: null,
    openStarter: async () => {
      const { attempt, isPaused, mode, pack, starter } = get();

      if (mode !== 'physical' || !pack || isPaused || starter === 'loading' || starter === 'loaded') return;

      // the starter never replaces work: anything but an untouched new project stays as it is
      if (!isPristineDocument()) {
        set({ notice: null, starter: 'needs-new-project' });

        return;
      }

      const controller = new AbortController();
      const isCurrent = () => get().attempt === attempt && loadController === controller;

      loadController = controller;
      set({ notice: null, starter: 'loading' });

      try {
        const { name, scene } = await loadStarter(pack, {
          canImport: () => isCurrent() && !get().isPaused && isPristineDocument(),
          isCurrent: () => isCurrent() && !get().isPaused,
          signal: controller.signal,
        });

        if (isCurrent()) set({ starter: 'loaded', starterName: name, starterScene: scene });
      } catch (error) {
        if (!isCurrent()) return;

        if (isAbortError(error)) {
          set({ starter: 'idle' });
        } else if (error instanceof StarterTargetChangedError) {
          set({ notice: 'changed', starter: 'idle' });
        } else {
          console.error('First project guide: the starter could not be loaded', error);
          set({ starter: 'failed' });
        }
      } finally {
        if (loadController === controller) loadController = null;
      }
    },
    pack: null,
    placedAt: null,
    placementSince: null,
    report: (answer) => {
      if (!isMaking('attend')) return;

      match(answer)
        // a finished job is the operator's word, and only for the machine that is still in reach
        .with('finished', () => {
          if (!get().isPaused) set({ notice: null, runReport: null, step: 'inspect' });
        })
        // not started yet: the final check again before Go
        .with('unstarted', () => set({ ...runConfirmations, notice: null, step: 'review' }))
        .with('running', 'stopped', (runReport) => set({ runReport }))
        .exhaustive();
    },
    retryCompletion: async () => {
      if (get().completion === 'failed') await saveCompletion();
    },
    runReport: null,
    setAcknowledged: (isAcknowledged) => set({ isAcknowledged }),
    setCollapsed: (isCollapsed) => set({ isCollapsed }),
    setFocused: (isFocused) => {
      if (!isMaking('focus')) return;

      // confirming focus starts a new placement session; the photo has to be taken after it
      set(isFocused ? { ...placementConfirmations, isFocused, placementSince: Date.now() } : focusConfirmations);
    },
    setReady: (isReady) => {
      if (isMaking('review')) set({ isReady, notice: null });
    },
    setTargetLive: (isLive) => {
      const { isAcknowledged, isOpen, isPaused, mode, step } = get();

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

      // back again before a run: whatever was checked before the interruption is checked again
      if (step !== 'project' || isAcknowledged) invalidate('machine');
    },
    startRun: (handOff) => {
      const { isPaused, isReady } = get();

      if (!isMaking('review') || isPaused || !isReady) return false;

      const change = compareStarter();

      if (change !== 'same') {
        invalidate(change === 'job' ? 'document' : 'position');

        return false;
      }

      // the ordinary Go button prepares the job; the guide only hands focus to it when it can take it
      if (!handOff()) {
        set({ notice: 'handoff' });

        return false;
      }

      set({ ...runConfirmations, isReady: true, notice: null, step: 'attend' });

      return true;
    },
    toReading: () => {
      const { isOpen, mode, step } = get();

      if (!isOpen || mode !== 'physical' || step === 'success') return;

      abortLoading();
      set({
        ...allConfirmations,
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
