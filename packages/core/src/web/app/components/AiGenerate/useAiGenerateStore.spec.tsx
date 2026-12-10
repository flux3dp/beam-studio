import { getAiImageHistory } from '@core/helpers/api/ai-image';
import type { Style } from '@core/helpers/api/ai-image-config';
import { LASER_FRIENDLY_VALUE } from './constants';
import type { ImageInput } from './types';
import { isFormDirty, useAiGenerateStore } from './useAiGenerateStore';

jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));

const mockGetAiImageHistory = getAiImageHistory as jest.MockedFunction<typeof getAiImageHistory>;
const MOCK_USER = { email: 'user@example.com' } as any;

describe('useAiGenerateStore', () => {
  beforeEach(() => {
    useAiGenerateStore.getState().resetForm();
    useAiGenerateStore.setState({ historyItems: [], historyLoading: false, showHistory: false });
    jest.clearAllMocks();
  });

  describe('Image Inputs', () => {
    it('adds image inputs correctly', () => {
      const fileInput: ImageInput = { file: new File([], 'a.jpg'), id: '1', type: 'file' };
      const urlInput: ImageInput = { id: '2', type: 'url', url: 'http://a.com/b.jpg' };

      const store = useAiGenerateStore.getState();

      store.addImageInput(fileInput);
      store.addImageInput(urlInput);

      expect(useAiGenerateStore.getState().imageInputs).toEqual([fileInput, urlInput]);
    });

    it('removes image inputs by id', () => {
      const input: ImageInput = { id: '1', type: 'url', url: 'a' };

      useAiGenerateStore.setState({ imageInputs: [input] });

      useAiGenerateStore.getState().removeImageInput('1');
      expect(useAiGenerateStore.getState().imageInputs).toHaveLength(0);
    });

    it('clears all inputs', () => {
      useAiGenerateStore.setState({ imageInputs: [{ id: '1', type: 'url', url: 'a' }] });
      useAiGenerateStore.getState().clearImageInputs();
      expect(useAiGenerateStore.getState().imageInputs).toHaveLength(0);
    });
  });

  describe('Form Fields', () => {
    it('updates input fields', () => {
      useAiGenerateStore.getState().setInputField('desc', 'test');
      expect(useAiGenerateStore.getState().inputFields.desc).toBe('test');
    });

    it('resets form to defaults', () => {
      useAiGenerateStore.setState({ maxImages: 5, styleId: 'custom' });
      useAiGenerateStore.getState().resetForm();

      const state = useAiGenerateStore.getState();

      expect(state.maxImages).toBe(1);
      expect(state.styleId).toBe('customize');
    });
  });

  describe('isFormDirty', () => {
    const fresh = (styleId = 'line-art') => ({ ...useAiGenerateStore.getState(), styleId });

    it('is false for a fresh form with the auto-selected default style', () => {
      expect(isFormDirty(fresh(), 'line-art')).toBe(false);
    });

    it.each([
      ['maxImages', { maxImages: 2 }],
      ['isLaserFriendly', { isLaserFriendly: false }],
      ['a prompt', { inputFields: { description: 'cat' } }],
      ['a reference image', { imageInputs: [{ id: '1', type: 'url', url: 'a' }] }],
      ['another style', { styleId: 'customize' }],
      ['the ratio', { dimensions: { aspectRatio: '4:3', size: '1K' } }],
      ['the size', { dimensions: { aspectRatio: '1:1', size: '2K' } }],
      ['results', { generatedImages: ['a'] }],
      ['an error', { errorMessage: 'failed' }],
    ])('is true after changing only %s', (_, change) => {
      expect(isFormDirty({ ...fresh(), ...(change as any) }, 'line-art')).toBe(true);
    });

    it('ignores empty input values', () => {
      expect(isFormDirty({ ...fresh(), inputFields: { description: '' } }, 'line-art')).toBe(false);
    });
  });

  describe('Laser Friendly', () => {
    const styles = [
      { id: 'flat', inputFields: [{ key: 'description' }] },
      { id: 'logo', inputFields: [{ key: 'description' }, { key: 'text_to_display' }] },
    ] as Style[];

    it('is on by default and after a reset', () => {
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(true);

      useAiGenerateStore.getState().toggleLaserFriendly();
      useAiGenerateStore.getState().resetForm();
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(true);
    });

    it('is switched by the toggle only', () => {
      const store = useAiGenerateStore.getState();

      store.toggleLaserFriendly();
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(false);

      store.toggleLaserFriendly();
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(true);
    });

    it('stays on when the style changes', () => {
      const store = useAiGenerateStore.getState();

      store.setStyle('flat', styles);
      store.setStyle('logo', styles);

      expect(useAiGenerateStore.getState().styleId).toBe('logo');
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(true);
    });

    it('stays off when the style changes', () => {
      const store = useAiGenerateStore.getState();

      store.toggleLaserFriendly();
      store.setStyle('logo', styles);

      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(false);
    });

    it('still drops the fields the new style does not have', () => {
      const store = useAiGenerateStore.getState();

      store.setStyle('logo', styles);
      store.setInputField('description', 'a fox');
      store.setInputField('text_to_display', 'FLUX');
      store.setStyle('flat', styles);

      expect(useAiGenerateStore.getState().inputFields).toEqual({ description: 'a fox' });
    });
  });

  // --- History ---
  describe('History Actions', () => {
    it('loads history only if empty', async () => {
      mockGetAiImageHistory.mockResolvedValue({ data: [] } as any);
      useAiGenerateStore.setState({ user: MOCK_USER });

      useAiGenerateStore.getState().toggleHistory();
      expect(mockGetAiImageHistory).toHaveBeenCalled();

      useAiGenerateStore.getState().toggleHistory();
      jest.clearAllMocks();

      useAiGenerateStore.getState().toggleHistory();
    });

    it('does not request history while signed out', () => {
      useAiGenerateStore.setState({ user: null });
      useAiGenerateStore.getState().toggleHistory();

      expect(useAiGenerateStore.getState().showHistory).toBe(true);
      expect(mockGetAiImageHistory).not.toHaveBeenCalled();
    });

    it('loads history when the user signs in while it is open', () => {
      mockGetAiImageHistory.mockResolvedValue({ data: [] } as any);
      useAiGenerateStore.setState({ showHistory: true, user: null });

      useAiGenerateStore.getState().setUser(MOCK_USER);

      expect(useAiGenerateStore.getState().user).toBe(MOCK_USER);
      expect(mockGetAiImageHistory).toHaveBeenCalledTimes(1);
    });

    it('does not load history on sign in when it is closed', () => {
      useAiGenerateStore.setState({ showHistory: false, user: null });

      useAiGenerateStore.getState().setUser(MOCK_USER);

      expect(mockGetAiImageHistory).not.toHaveBeenCalled();
    });

    it('updates history items', () => {
      const item = { state: 'pending', uuid: '1' } as any;

      useAiGenerateStore.setState({ historyItems: [item] });

      useAiGenerateStore.getState().updateHistoryItem('1', { state: 'success' });
      expect(useAiGenerateStore.getState().historyItems[0].state).toBe('success');
    });

    it('imports history item to form', () => {
      const item = {
        max_images: 4,
        prompt_data: { inputs: { desc: 'foo' }, style: 'logo' },
        result_urls: ['a.jpg'],
      } as any;

      // User is viewing history panel when importing
      useAiGenerateStore.setState({ showHistory: true });
      useAiGenerateStore.getState().importFromHistory(item);

      const state = useAiGenerateStore.getState();

      expect(state.maxImages).toBe(4);
      expect(state.inputFields.desc).toBe('foo');
      expect(state.styleId).toBe('logo');
      expect(state.showHistory).toBe(false);
    });

    it('takes laser friendly from the imported history item', () => {
      const item = (inputs: Record<string, string>) =>
        ({ max_images: 1, prompt_data: { inputs, style: 'logo' }, result_urls: [] }) as any;

      useAiGenerateStore.setState({ showHistory: true });
      useAiGenerateStore.getState().importFromHistory(item({ desc: 'foo' }));
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(false);

      useAiGenerateStore.setState({ showHistory: true });
      useAiGenerateStore.getState().importFromHistory(item({ color: LASER_FRIENDLY_VALUE, desc: 'foo' }));
      expect(useAiGenerateStore.getState().isLaserFriendly).toBe(true);
      expect(useAiGenerateStore.getState().inputFields).toEqual({ desc: 'foo' });
    });
  });
});
