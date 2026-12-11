import type { LayerModuleType } from '@core/app/constants/layer-module/layer-modules';
import type { EngraveDpiOption } from '@core/app/constants/resolutions';
import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

/** The physical machine whose checklist opened the guide. An `IDeviceInfo` fits as it is. */
export interface GuideMachine {
  model: WorkAreaModel;
  name: string;
  serial?: string;
  uuid?: string;
}

/**
 * What the opener asked for. `read` is the illustrated reading edition: no pack, no completion, no
 * machine. `make` is the physical edition, given only when every condition for it holds at opening
 * (otherwise it reads, docs/prd/first-engraving-onboarding.md §8 "Opening and routing").
 */
export type GuideIntent = 'make' | 'read';

export interface OpenFirstProjectGuideOptions {
  /**
   * Read or make. Left out, an opener that passes `onComplete` asks to make (the checklist's
   * original call) and every other one reads.
   */
  intent?: GuideIntent;
  /** The machine the checklist row belongs to; leave it out to read the guide without a machine. */
  machine?: GuideMachine | null;
  /**
   * Display only: the line the checklist names the machine with (name · model · address or serial
   * end), so two machines with the same name stay apart in the guide too. Never an identity.
   */
  machineLabel?: string;
  /** Shown as "Back to checklist" on the last page; without it that button reads "Close". */
  onBackToChecklist?: () => void;
  /**
   * The checklist's completion of its test-engraving row for `machine` (source `first-project`).
   * Called once per "I made this piece" (again on Retry), so it has to be idempotent; a rejection
   * means the record could not be saved. Reading drops it.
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
  /** what a good result looks like, on Check your piece (the generic sentence without it) */
  inspect?: string;
  /** stock, size and thickness, shown after "Material:" */
  material: string;
  /** the project's name; the loaded document is named after it */
  name: string;
  /** the final checkbox on Check before starting: placement, bed, exhaust, lid, staying */
  readyCheck?: string;
  /** the reviewed safety sentences for this pack, shown above the ones the app already ships */
  safety: string[];
}

/**
 * A pack whose artwork is one embedded raster image (docs/prd/first-engraving-onboarding.md §8):
 * checked by its own rules instead of the vector contract, which rejects every image.
 */
export interface RasterArtwork {
  kind: 'bm2-example-raster';
  /**
   * The PNG the project embeds, also bundled on its own (same bytes) as the picture both editions
   * show; `path` is relative to the app, like the starter's
   */
  picture: { height: number; path: string; sha256: string; width: number };
  /** the drawn width and height in scene units (10 per mm), square */
  sizeUnits: number;
  /** provenance only, not read at runtime: the reviewed example this revision was derived from */
  source: { path: string; sha256: string };
}

/** The reviewed layer settings of a pack's one engraving layer, shown read-only and checked on import */
export interface StarterRecipe {
  /** air assist, % */
  airAssist: number;
  dpi: EngraveDpiOption;
  module: LayerModuleType;
  /** repeat */
  passes: number;
  /** % */
  power: number;
  shading: boolean;
  /** mm/s */
  speed: number;
}

/** The blank the pack was tested on, mm */
export interface StarterStock {
  height: number;
  thickness: number;
  width: number;
}

/**
 * A reviewed starter: its artwork, the exact model it was tested on and its words. Supplied by
 * hardware education; a pack is offered only once `approvedReview` is set (product and hardware
 * safety sign-off, PRD open decision 2).
 */
export interface StarterPack {
  /**
   * Which review approved this revision; null keeps the pack unavailable (reading edition only).
   * Only an approved pack can be made; an unapproved one may still illustrate reading.
   */
  approvedReview: null | string;
  /** absent: the original vector contract (plain shapes only) */
  artwork?: RasterArtwork;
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
  /** the tested layer settings (a raster pack has them; checked against the file and the canvas) */
  recipe?: StarterRecipe;
  /** a photo of the approved finished specimen, bundled like the starter; none before approval */
  resultPhoto?: null | string;
  revision: number;
  stock?: StarterStock;
}

export type GuideMode = 'physical' | 'reading';

/**
 * The seven numbered pages both editions share (docs/prd/first-engraving-onboarding.md §7), then
 * the physical edition's success page
 */
export type GuideStep = 'attend' | 'example' | 'focus' | 'inspect' | 'place' | 'project' | 'review' | 'success';

export type StarterStatus = 'failed' | 'idle' | 'loaded' | 'loading' | 'needs-new-project';

export type CompletionStatus = 'failed' | 'idle' | 'saved' | 'saving';
