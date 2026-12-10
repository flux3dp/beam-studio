import { create } from 'zustand';

import type { AiImageGenerationData } from '@core/helpers/api/ai-image';
import { getAiImageHistory } from '@core/helpers/api/ai-image';
import type { Style } from '@core/helpers/api/ai-image-config';
import { fluxIDEvents, getCurrentUser } from '@core/helpers/api/flux-id';
import i18n from '@core/helpers/i18n';
import type { IUser } from '@core/interfaces/IUser';

import { LASER_FRIENDLY_VALUE } from './constants';
import type { GenerationStatus, ImageDimensions, ImageInput } from './types';
import { getStyleConfig } from './utils/categories';
import { getInputFieldsForStyle } from './utils/inputFields';

interface State {
  dimensions: ImageDimensions;
  // UI & Status
  errorMessage: null | string;
  /** Set by "View results" in the ready message: the results heading takes focus once it is shown */
  focusResultsOnOpen: boolean;
  generatedImages: string[];
  generationStatus: GenerationStatus;
  generationUuid: null | string;
  // Global state (shared across desktop/mobile)
  hasInitializedStyle: boolean;
  // History Data
  historyError: null | string;
  historyItems: AiImageGenerationData[];
  historyLoading: boolean;
  historyOffset: number;
  imageInputs: ImageInput[];
  inputFields: Record<string, string>;
  isGenerateDisabled: boolean;
  isLaserFriendly: boolean;
  // Form
  maxImages: number;
  /** An image from the canvas waiting to be added as a reference once the style config is loaded */
  pendingReference: File | null;
  /** Why the last canvas image could not be added, shown under the style selector */
  referenceNotice: null | string;
  scrollDirection: 'bottom' | 'top';
  // Scroll control - increment scrollTrigger to trigger a scroll
  scrollTrigger: number;
  showHistory: boolean;
  /** Increment to move keyboard focus to the style selector (after a reset or reusing history settings) */
  styleFocusRequest: number;
  styleId: string;
  user: IUser | null;
}

interface Actions {
  addImageInput: (input: ImageInput) => void;

  clearGenerationResults: () => void;
  clearImageInputs: () => void;

  importFromHistory: (item: AiImageGenerationData) => void;
  loadHistory: () => Promise<void>;
  markStyleInitialized: () => void;
  removeImageInput: (id: string) => void;
  requestStyleFocus: () => void;
  resetForm: () => void;

  setGenerateDisabled: (disabled: boolean) => void;
  setInputField: (key: string, value: string) => void;
  setState: (state: Partial<State>) => void;
  setStyle: (styleId: string, styles?: Style[]) => void;
  setUser: (user: IUser | null) => void;

  toggleHistory: () => void;
  toggleLaserFriendly: () => void;
  triggerScroll: (target: 'bottom' | 'top') => void;
  updateHistoryItem: (uuid: string, updates: Partial<AiImageGenerationData>) => void;
}

const FORM_DEFAULTS = {
  dimensions: { aspectRatio: '1:1', size: '1K' } as ImageDimensions,
  errorMessage: null,
  generatedImages: [],
  generationStatus: 'idle' as GenerationStatus,
  generationUuid: null,
  imageInputs: [],
  inputFields: {},
  // on until the user turns it off: the image is made to be engraved, and a laser reproduces
  // neither colours nor soft gradients
  isLaserFriendly: true,
  maxImages: 1,
  styleId: 'customize',
};

const INITIAL_STATE: State = {
  ...FORM_DEFAULTS,
  focusResultsOnOpen: false,
  hasInitializedStyle: false,
  historyError: null,
  historyItems: [],
  historyLoading: false,
  historyOffset: 0,
  isGenerateDisabled: false,
  pendingReference: null,
  referenceNotice: null,
  scrollDirection: 'top',
  scrollTrigger: 0,
  showHistory: false,
  styleFocusRequest: 0,
  user: getCurrentUser(),
};

type FormState = Pick<
  State,
  | 'dimensions'
  | 'errorMessage'
  | 'generatedImages'
  | 'imageInputs'
  | 'inputFields'
  | 'isLaserFriendly'
  | 'maxImages'
  | 'styleId'
>;

/**
 * Whether Reset form would change anything.
 * @param initialStyleId the style a fresh form ends up with (the auto-selected server default), which does not count
 */
export const isFormDirty = (state: FormState, initialStyleId: string): boolean =>
  Object.values(state.inputFields).some((value) => !!value) ||
  state.imageInputs.length > 0 ||
  state.styleId !== initialStyleId ||
  state.dimensions.aspectRatio !== FORM_DEFAULTS.dimensions.aspectRatio ||
  state.dimensions.size !== FORM_DEFAULTS.dimensions.size ||
  state.maxImages !== FORM_DEFAULTS.maxImages ||
  state.isLaserFriendly !== FORM_DEFAULTS.isLaserFriendly ||
  state.generatedImages.length > 0 ||
  !!state.errorMessage;

export const useAiGenerateStore = create<Actions & State>((set, get) => ({
  ...INITIAL_STATE,
  addImageInput: (input) => set((state) => ({ imageInputs: [...state.imageInputs, input] })),
  clearGenerationResults: () =>
    set({ errorMessage: null, generatedImages: [], generationStatus: 'idle', generationUuid: null }),
  clearImageInputs: () => set({ imageInputs: [] }),
  importFromHistory: (item) => {
    const dimensions: ImageDimensions = { aspectRatio: item.aspect_ratio, size: item.size };
    const { inputs } = item.prompt_data;

    // Remove imageCounts from inputs as it is not needed and automatically handled from maxImages
    delete inputs['image_counts'];

    if (inputs.color === LASER_FRIENDLY_VALUE) {
      set({ isLaserFriendly: true });
      delete inputs['color'];
    } else {
      set({ isLaserFriendly: false });
    }

    set({
      dimensions,
      generatedImages: item.result_urls || [],
      generationStatus: item.state === 'success' ? 'success' : 'idle',
      imageInputs: item.image_urls?.map((url, i) => ({ id: `hist-${item.uuid}-${i}`, type: 'url', url })) || [],
      inputFields: inputs,
      maxImages: item.max_images,
      styleId: item.prompt_data?.style || 'customize',
    });
    get().toggleHistory();
  },
  loadHistory: async () => {
    // History belongs to an account: signed out, the panel asks to sign in instead
    if (get().historyLoading || !get().user) return;

    set({ historyError: null, historyLoading: true, historyOffset: 0 });

    try {
      const res = await getAiImageHistory();

      if ('error' in res) {
        set({ historyError: res.error, historyLoading: false });
      } else {
        set({ historyItems: res.data, historyLoading: false, historyOffset: res.data.length });
      }
    } catch (err) {
      set({
        historyError: err instanceof Error ? err.message : i18n.lang.beambox.ai_generate.history.error_message,
        historyLoading: false,
      });
    }
  },
  markStyleInitialized: () => set({ hasInitializedStyle: true }),
  removeImageInput: (id) => set((state) => ({ imageInputs: state.imageInputs.filter((i) => i.id !== id) })),
  requestStyleFocus: () => set((state) => ({ styleFocusRequest: state.styleFocusRequest + 1 })),
  resetForm: () => set({ ...FORM_DEFAULTS, hasInitializedStyle: false }),
  setGenerateDisabled: (isGenerateDisabled) => set({ isGenerateDisabled }),
  setInputField: (key, value) => set((state) => ({ inputFields: { ...state.inputFields, [key]: value } })),
  setState: (updates) => set((state) => ({ ...state, ...updates })),
  setStyle: (styleId = 'customize', styles = []) =>
    set((state) => {
      const styleConfig = getStyleConfig(styleId, styles);
      const validKeys = new Set(getInputFieldsForStyle(styleConfig.id, styles).map((f) => f.key));
      const inputFields = Object.fromEntries(Object.entries(state.inputFields).filter(([key]) => validKeys.has(key)));

      return { inputFields, styleId };
    }),
  setUser: (user) => {
    const { showHistory, user: prevUser } = get();

    set({ user });

    // Signing in while the history panel is open shows that account's history right away
    if (user && !prevUser && showHistory) get().loadHistory();
  },
  toggleHistory: () => {
    const { historyLoading, scrollTrigger, showHistory } = get();

    if (!showHistory && !historyLoading) {
      get().loadHistory();
    }

    // Trigger scroll to top when toggling history
    set({ scrollDirection: 'top', scrollTrigger: scrollTrigger + 1, showHistory: !showHistory });
  },
  // only the flag: the prompt it stands for is added when the request is built, so nothing that
  // rewrites inputFields (a style change, a history import) can switch it off behind the user's back
  toggleLaserFriendly: () => set((s) => ({ isLaserFriendly: !s.isLaserFriendly })),
  triggerScroll: (scrollDirection) => set((state) => ({ scrollDirection, scrollTrigger: state.scrollTrigger + 1 })),
  updateHistoryItem: (uuid, updates) =>
    set((state) => ({
      historyItems: state.historyItems.map((item) => (item.uuid === uuid ? { ...item, ...updates } : item)),
    })),
}));

// Setup global user event listener (runs once when module loads)
fluxIDEvents.on('update-user', (user: IUser | null) => {
  useAiGenerateStore.getState().setUser(user);
});
