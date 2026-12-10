const mockShowLoginDialog = jest.fn();
const mockCreateAiImageTask = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: (...args: any[]) => mockShowLoginDialog(...args),
}));
jest.mock('@core/app/actions/alert-caller', () => ({ popUpCreditAlert: jest.fn() }));
jest.mock('@core/helpers/api/ai-image', () => ({
  createAiImageTask: (...args: any[]) => mockCreateAiImageTask(...args),
  getAiImageHistory: jest.fn(),
  pollTaskUntilComplete: jest.fn(),
}));
jest.mock('@core/helpers/api/flux-id', () => ({
  fluxIDEvents: { on: jest.fn() },
  getCurrentUser: jest.fn(),
  getInfo: jest.fn(),
}));

import { handleImageGeneration } from './handleImageGeneration';

describe('handleImageGeneration', () => {
  beforeEach(() => jest.clearAllMocks());

  it('opens the silent sign-in dialog and does not generate while signed out', async () => {
    await handleImageGeneration({ style: 'customize', styles: [], user: null });

    expect(mockShowLoginDialog).toHaveBeenCalledWith(undefined, true);
    expect(mockCreateAiImageTask).not.toHaveBeenCalled();
  });
});
