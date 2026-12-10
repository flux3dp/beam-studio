import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';

import { useAiGenerateStore } from '../useAiGenerateStore';

import { addCanvasImageAsReference } from './addCanvasImageAsReference';

jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));

const mockFetch = jest.fn();

const image = (attrs: Record<string, string>) => {
  const elem = document.createElementNS('http://www.w3.org/2000/svg', 'image');

  Object.entries(attrs).forEach(([key, value]) => elem.setAttribute(key, value));

  return elem;
};

const respondWith = (blob: Blob) => mockFetch.mockResolvedValue({ blob: async () => blob });

describe('addCanvasImageAsReference', () => {
  beforeAll(() => {
    global.fetch = mockFetch as any;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useCanvasStore.setState({ drawerMode: 'none' });
    useAiGenerateStore.getState().resetForm();
    useAiGenerateStore.setState({ pendingReference: null, referenceNotice: null, showHistory: true });
  });

  test('reads the source image and opens the AI Create editor with it pending', async () => {
    respondWith(new Blob(['png'], { type: 'image/png' }));

    await addCanvasImageAsReference(image({ origImage: 'blob:source', 'xlink:href': 'data:preview' }));

    expect(mockFetch).toHaveBeenCalledWith('blob:source');

    const { imageInputs, pendingReference, referenceNotice, showHistory } = useAiGenerateStore.getState();

    expect(pendingReference).toBeInstanceOf(File);
    expect(pendingReference?.type).toBe('image/png');
    expect(referenceNotice).toBeNull();
    expect(showHistory).toBe(false);
    // added by the drawer once the style config is known, not here
    expect(imageInputs).toHaveLength(0);
    expect(useCanvasStore.getState().drawerMode).toBe('ai-generate');
  });

  test('falls back to the displayed image', async () => {
    respondWith(new Blob(['png'], { type: 'image/png' }));
    await addCanvasImageAsReference(image({ 'xlink:href': 'data:preview' }));
    expect(mockFetch).toHaveBeenCalledWith('data:preview');
  });

  test.each([
    ['an unsupported type', new Blob(['bmp'], { type: 'image/bmp' }), 'Only JPEG, PNG, and WebP images are supported'],
    [
      'an oversized image',
      new Blob([new Uint8Array(11 * 1024 * 1024)], { type: 'image/png' }),
      'File size must be less than 10MB',
    ],
  ])('explains %s in the editor instead of adding it', async (_, blob, message) => {
    respondWith(blob);
    await addCanvasImageAsReference(image({ origImage: 'blob:source' }));

    const { pendingReference, referenceNotice } = useAiGenerateStore.getState();

    expect(pendingReference).toBeNull();
    expect(referenceNotice).toContain(message);
    expect(useCanvasStore.getState().drawerMode).toBe('ai-generate');
  });

  test('says so when the image cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mockFetch.mockRejectedValue(new Error('gone'));
    await addCanvasImageAsReference(image({ origImage: 'blob:revoked' }));
    expect(useAiGenerateStore.getState().referenceNotice).toBe("Couldn't read the selected image.");
  });

  test('a second press while one image is pending adds nothing', async () => {
    respondWith(new Blob(['png'], { type: 'image/png' }));

    const elem = image({ origImage: 'blob:source' });

    await Promise.all([addCanvasImageAsReference(elem), addCanvasImageAsReference(elem)]);
    await addCanvasImageAsReference(elem);

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  test('returns focus to the action when AI Create closes', async () => {
    jest.useFakeTimers();
    respondWith(new Blob(['png'], { type: 'image/png' }));
    document.body.innerHTML = '<button id="use-in-ai-create">Use in AI Create</button>';

    await addCanvasImageAsReference(image({ origImage: 'blob:source' }));
    useCanvasStore.getState().setDrawerMode('none');
    jest.runAllTimers();

    expect(document.activeElement?.id).toBe('use-in-ai-create');
    jest.useRealTimers();
  });
});
