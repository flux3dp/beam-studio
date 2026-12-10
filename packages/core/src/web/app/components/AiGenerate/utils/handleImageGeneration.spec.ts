const mockShowLoginDialog = jest.fn();
const mockCreateAiImageTask = jest.fn();
const mockPollTaskUntilComplete = jest.fn();
const mockNotifyGenerationReady = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: (...args: any[]) => mockShowLoginDialog(...args),
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUpCreditAlert: jest.fn() }));
jest.mock('@core/helpers/api/ai-image', () => ({
  createAiImageTask: (...args: any[]) => mockCreateAiImageTask(...args),
  getAiImageHistory: jest.fn(),
  pollTaskUntilComplete: (...args: any[]) => mockPollTaskUntilComplete(...args),
}));
jest.mock('./notifyGenerationReady', () => ({
  notifyGenerationReady: (...args: any[]) => mockNotifyGenerationReady(...args),
}));
jest.mock('@core/helpers/api/flux-id', () => ({
  fluxIDEvents: { on: jest.fn() },
  getCurrentUser: jest.fn(),
  getInfo: jest.fn(),
}));

import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import { useAiGenerateStore } from '../useAiGenerateStore';

import { handleImageGeneration } from './handleImageGeneration';

const USER = { email: 'a@b.c', info: { credit: 10 } } as any;

describe('handleImageGeneration', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the silent sign-in dialog and does not generate while signed out', async () => {
    await handleImageGeneration({ style: 'customize', styles: [], user: null });

    expect(mockShowLoginDialog).toHaveBeenCalledWith(undefined, true);
    expect(mockCreateAiImageTask).not.toHaveBeenCalled();
  });

  describe('ready message', () => {
    beforeEach(() => {
      useAiGenerateStore.getState().resetForm();
      useAiGenerateStore.setState({ inputFields: { description: 'a cat' }, user: null });
      mockCreateAiImageTask.mockResolvedValue({ uuid: 'uuid-1' });
    });

    it('is requested when a generation succeeds while AI Create is closed', async () => {
      useCanvasStore.setState({ drawerMode: 'none' });
      mockPollTaskUntilComplete.mockResolvedValue({ imageUrls: ['url-1'], success: true });

      await handleImageGeneration({ style: 'customize', styles: [], user: USER });

      expect(mockNotifyGenerationReady).toHaveBeenCalledWith('uuid-1');
    });

    it('is not requested while AI Create is open', async () => {
      useCanvasStore.setState({ drawerMode: 'ai-generate' });
      mockPollTaskUntilComplete.mockResolvedValue({ imageUrls: ['url-1'], success: true });

      await handleImageGeneration({ style: 'customize', styles: [], user: USER });

      expect(mockNotifyGenerationReady).not.toHaveBeenCalled();
    });

    it.each([
      ['fails', { error: 'boom', success: false }],
      ['returns no image', { imageUrls: [], success: true }],
    ])('is not requested when the generation %s', async (_, result) => {
      useCanvasStore.setState({ drawerMode: 'none' });
      mockPollTaskUntilComplete.mockResolvedValue(result);

      await handleImageGeneration({ style: 'customize', styles: [], user: USER });

      expect(mockNotifyGenerationReady).not.toHaveBeenCalled();
    });
  });

  describe('reference images', () => {
    const style = (id: string, modes: string[]) => ({
      displayName: id,
      id,
      inputFields: [{ key: 'description', label: 'Description', placeholder: '', required: false }],
      modes,
      previewImage: '',
      tags: [],
    });
    const STYLES = [style('edit-style', ['edit', 'text-to-image']), style('text-style', ['text-to-image'])] as any;
    const image = { file: new File(['a'], 'a.png', { type: 'image/png' }), id: 'img-1', type: 'file' as const };

    beforeEach(() => {
      useAiGenerateStore.getState().resetForm();
      useAiGenerateStore.setState({ imageInputs: [image], inputFields: { description: 'a cat' }, user: null });
      useCanvasStore.setState({ drawerMode: 'ai-generate' });
      mockCreateAiImageTask.mockResolvedValue({ error: 'stop here' });
    });

    it('are sent with a style that takes them', async () => {
      await handleImageGeneration({ style: 'edit-style', styles: STYLES, user: USER });

      expect(mockCreateAiImageTask.mock.calls[0][0].image_inputs).toEqual([image.file]);
    });

    it('are neither sent nor counted with a text-only style, and stay in the store', async () => {
      await handleImageGeneration({ style: 'text-style', styles: STYLES, user: USER });

      expect(mockCreateAiImageTask.mock.calls[0][0].image_inputs).toEqual([]);
      expect(useAiGenerateStore.getState().imageInputs).toEqual([image]);
    });

    it('do not stand in for a description with a text-only style', async () => {
      const noFields = [{ ...STYLES[1], inputFields: [] }];

      useAiGenerateStore.setState({ inputFields: {} });
      await handleImageGeneration({ style: 'text-style', styles: noFields, user: USER });

      expect(mockCreateAiImageTask).not.toHaveBeenCalled();
      expect(useAiGenerateStore.getState().errorMessage).toBeTruthy();
    });
  });
});
