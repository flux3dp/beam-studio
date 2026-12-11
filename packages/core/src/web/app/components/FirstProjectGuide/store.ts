import { match } from 'ts-pattern';
import { create } from 'zustand';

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

interface GuideState {
  /** bumped on every open and close: late results of an earlier attempt are dropped */
  attempt: number;
  completion: CompletionStatus;
  /** the physical edition's safety checkbox; per attempt, in memory only */
  isAcknowledged: boolean;
  isCollapsed: boolean;
  isOpen: boolean;
  /** physical edition: the bound machine is not the editor's live target, so machine steps wait */
  isPaused: boolean;
  machine: GuideMachine | null;
  /** display only: how the checklist names the machine (name · model · address or serial end) */
  machineLabel: null | string;
  mode: GuideMode;
  /** shown once after the machine or the document changed under the attempt */
  notice: 'changed' | null;
  onBackToChecklist: (() => void) | null;
  onComplete: (() => Promise<unknown> | unknown) | null;
  /** the element focused when the guide opened; focus goes back there when it closes */
  opener: HTMLElement | null;
  pack: null | StarterPack;
  starter: StarterStatus;
  /** the name the loaded starter document got, to recognize it later in this attempt */
  starterName: null | string;
  step: GuideStep;
}

interface GuideActions {
  back: () => void;
  cancelStarter: () => void;
  close: () => void;
  confirmMade: () => Promise<void>;
  confirmPlacement: () => void;
  next: () => void;
  /** physical edition, Stay with the machine: the operator has not started the job yet */
  notStarted: () => void;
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
  /** physical edition, Stay with the machine: the Dashboard shows this example finished */
  reportFinished: () => void;
  retryCompletion: () => Promise<void>;
  setAcknowledged: (isAcknowledged: boolean) => void;
  setCollapsed: (isCollapsed: boolean) => void;
  /** physical edition: whether the bound machine is the editor's selected, discovered machine */
  setTargetLive: (isLive: boolean) => void;
  /** physical edition, Check before starting: checks the attempt, then moves to Stay with the machine */
  startRun: () => boolean;
  /**
   * The physical edition becomes the reading edition (the window narrowed to phone width): a load in
   * progress is canceled, the completion is dropped, the project stays as it is. Making again needs
   * a new, explicit Engrave the example.
   */
  toReading: () => void;
}

const attemptState = {
  completion: 'idle',
  isAcknowledged: false,
  isCollapsed: false,
  isPaused: false,
  notice: null,
  starter: 'idle',
  starterName: null,
  step: 'project',
} as const satisfies Partial<GuideState>;

let loadController: AbortController | null = null;

const abortLoading = () => {
  loadController?.abort();
  loadController = null;
};

export const useFirstProjectGuideStore = create<GuideActions & GuideState>((set, get) => {
  const isStillStarter = () => {
    const { pack, starterName } = get();

    return !!pack && isStarterDocument(pack, starterName);
  };

  /**
   * The machine or the document changed under the attempt: back to Open the example (the first page
   * if it was not passed yet), acknowledgments cleared, and the completion action gone until the
   * steps are done again. A changed document also needs a fresh starter.
   */
  const invalidate = (reason: 'document' | 'machine') => {
    const { starter, step } = get();

    if (step === 'success') return;

    if (starter === 'loading') abortLoading();

    const keepsStarter = reason === 'machine' && starter === 'loaded' && isStillStarter();

    set({
      completion: 'idle',
      isAcknowledged: false,
      notice: 'changed',
      starter: keepsStarter ? 'loaded' : 'idle',
      starterName: keepsStarter ? get().starterName : null,
      step: step === 'project' ? 'project' : 'example',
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
    close: () => {
      abortLoading();
      set({ attempt: get().attempt + 1, isOpen: false });
    },
    confirmMade: async () => {
      const { completion, isPaused, mode, step } = get();

      if (mode !== 'physical' || step !== 'inspect' || isPaused || completion === 'saving') return;

      if (!isStillStarter()) {
        invalidate('document');

        return;
      }

      await saveCompletion();
    },
    confirmPlacement: () => {
      const { isPaused, mode, step } = get();

      if (mode !== 'physical' || step !== 'place' || isPaused) return;

      if (isStillStarter()) goTo('review');
      else invalidate('document');
    },
    isOpen: false,
    machine: null,

    machineLabel: null,

    mode: 'reading',

    next: () => {
      const { isAcknowledged, isPaused, mode, starter, step } = get();
      const isReading = mode === 'reading';
      const following = match<GuideStep, GuideStep | null>(step)
        .with('project', () => (isReading || isAcknowledged ? 'example' : null))
        .with('example', () => (isReading || (starter === 'loaded' && !isPaused) ? 'focus' : null))
        .with('focus', () => (isReading || !isPaused ? 'place' : null))
        // the physical edition moves on with its own buttons, which check the document first
        .with('place', () => (isReading ? 'review' : null))
        .with('review', () => (isReading ? 'attend' : null))
        .with('attend', () => (isReading ? 'inspect' : null))
        .with('inspect', 'success', () => null)
        .exhaustive();

      if (following) goTo(following);
    },

    notStarted: () => {
      const { mode, step } = get();

      if (mode === 'physical' && step === 'attend') goTo('review');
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
        const name = await loadStarter(pack, {
          canImport: () => isCurrent() && !get().isPaused && isPristineDocument(),
          signal: controller.signal,
        });

        if (isCurrent()) set({ starter: 'loaded', starterName: name });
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

    reportFinished: () => {
      const { mode, step } = get();

      if (mode === 'physical' && step === 'attend') goTo('inspect');
    },

    retryCompletion: async () => {
      if (get().completion === 'failed') await saveCompletion();
    },

    setAcknowledged: (isAcknowledged) => set({ isAcknowledged }),

    setCollapsed: (isCollapsed) => set({ isCollapsed }),

    setTargetLive: (isLive) => {
      const { isAcknowledged, isOpen, isPaused, mode, step } = get();

      if (!isOpen || mode !== 'physical' || step === 'success') return;

      if (!isLive) {
        if (!isPaused) set({ isPaused: true });

        return;
      }

      if (!isPaused) return;

      set({ isPaused: false });

      // back again: whatever was checked before the interruption is checked again
      if (step !== 'project' || isAcknowledged) invalidate('machine');
    },

    startRun: () => {
      const { isPaused, mode, step } = get();

      if (mode !== 'physical' || step !== 'review' || isPaused) return false;

      if (!isStillStarter()) {
        invalidate('document');

        return false;
      }

      goTo('attend');

      return true;
    },

    toReading: () => {
      const { isOpen, mode, step } = get();

      if (!isOpen || mode !== 'physical' || step === 'success') return;

      abortLoading();
      set({
        attempt: get().attempt + 1,
        completion: 'idle',
        isAcknowledged: false,
        isPaused: false,
        mode: 'reading',
        notice: null,
        onComplete: null,
        pack: null,
        starter: 'idle',
        starterName: null,
        step,
      });
    },
  };
});
