import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

/** The physical machine whose checklist opened the guide. An `IDeviceInfo` fits as it is. */
export interface GuideMachine {
  model: WorkAreaModel;
  name: string;
  serial?: string;
  uuid?: string;
}

export interface OpenFirstProjectGuideOptions {
  /** The machine the checklist row belongs to; leave it out to read the guide without a machine. */
  machine?: GuideMachine | null;
  /** Shown as "Back to checklist" on the last page; without it that button reads "Close". */
  onBackToChecklist?: () => void;
  /**
   * The checklist's completion of its test-engraving row for `machine` (source `first-project`).
   * Called once per "I made this piece" (again on Retry), so it has to be idempotent; a rejection
   * means the record could not be saved.
   */
  onComplete?: () => Promise<unknown> | unknown;
}

/** The words of one starter pack, written and approved together with its artwork. */
export interface StarterPackCopy {
  /** the checkbox the physical edition asks for on its safety page, per attempt */
  acknowledgment: string;
  /** one sentence naming the finished piece */
  description: string;
  /** how to focus this model on this material, one entry per step */
  focusSteps: string[];
  /** stock, size and thickness, shown after "Material:" */
  material: string;
  /** the project's name; the loaded document is named after it */
  name: string;
  /** the reviewed safety sentences for this pack, shown above the ones the app already ships */
  safety: string[];
}

/**
 * A reviewed starter: its artwork, the exact model it was tested on and its words. Supplied by
 * hardware education; a pack is offered only once `approvedReview` is set (product and hardware
 * safety sign-off, PRD open decision 2).
 */
export interface StarterPack {
  /** which review approved this revision; null keeps the pack unavailable (reading edition only) */
  approvedReview: null | string;
  /** bundled with the app and the web build; read on request and checked against `sha256` */
  asset: { path: string; sha256: string };
  /** English is required and is the fallback for languages the pack does not have */
  copy: Partial<Record<string, StarterPackCopy>> & { en: StarterPackCopy };
  /** stable project id */
  id: string;
  /** the names of the visible layers the artwork must have, in order (the contract allows one engraving layer) */
  layers: string[];
  /** the exact model; no nearest-model guesses */
  model: WorkAreaModel;
  revision: number;
}

export type GuideMode = 'physical' | 'reading';

/** The four numbered steps, then the two pages after the run (physical edition only) */
export type GuideStep = 'inspect' | 'place' | 'prepare' | 'review' | 'safety' | 'success';

export type StarterStatus = 'failed' | 'idle' | 'loaded' | 'loading' | 'needs-new-project';

export type CompletionStatus = 'failed' | 'idle' | 'saved' | 'saving';
