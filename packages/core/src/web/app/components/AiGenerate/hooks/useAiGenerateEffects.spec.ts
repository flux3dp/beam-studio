import { act, renderHook } from '@testing-library/react';

const mockShowLoginDialog = jest.fn();
const mockGetCurrentUser = jest.fn();
const mockHandleImageGeneration = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: (...args: any[]) => mockShowLoginDialog(...args),
}));
jest.mock('@core/helpers/api/flux-id', () => ({
  fluxIDEvents: { on: jest.fn() },
  getCurrentUser: () => mockGetCurrentUser(),
}));
jest.mock('@core/helpers/api/ai-image', () => ({ getAiImageHistory: jest.fn() }));
jest.mock('./useAiConfigQuery', () => ({
  useAiConfigQuery: () => ({ data: { categories: [], styles: [] }, isError: false, isFetching: false }),
}));
jest.mock('../utils/handleImageGeneration', () => ({
  handleImageGeneration: (...args: any[]) => mockHandleImageGeneration(...args),
}));

import { useAiGenerateEffects } from './useAiGenerateEffects';

describe('useAiGenerateEffects onSignIn', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);

      return 0;
    });
  });

  it('opens the silent sign-in dialog without generating', () => {
    const { result } = renderHook(() => useAiGenerateEffects());

    act(() => result.current.onSignIn());

    expect(mockShowLoginDialog).toHaveBeenCalledWith(expect.any(Function), true);
    expect(mockHandleImageGeneration).not.toHaveBeenCalled();
  });

  it('focuses Generate after a successful sign-in and still does not generate', () => {
    const { result } = renderHook(() => useAiGenerateEffects());
    const button = document.createElement('button');

    document.body.appendChild(button);
    (result.current.generateButtonRef as any).current = button;
    act(() => result.current.onSignIn());

    mockGetCurrentUser.mockReturnValue({ email: 'user@example.com' });
    mockShowLoginDialog.mock.calls[0][0]();

    expect(document.activeElement).toBe(button);
    expect(mockHandleImageGeneration).not.toHaveBeenCalled();
    button.remove();
  });

  it('leaves focus alone when sign-in is cancelled', () => {
    const { result } = renderHook(() => useAiGenerateEffects());
    const button = document.createElement('button');

    document.body.appendChild(button);
    (result.current.generateButtonRef as any).current = button;
    act(() => result.current.onSignIn());

    mockGetCurrentUser.mockReturnValue(null);
    mockShowLoginDialog.mock.calls[0][0]();

    expect(document.activeElement).not.toBe(button);
    button.remove();
  });
});
