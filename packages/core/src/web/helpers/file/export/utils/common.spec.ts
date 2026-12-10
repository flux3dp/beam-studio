const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: jest.fn(),
  popUp: (...args: unknown[]) => mockPopUp(...args),
}));

const mockGetHasUnsavedChanges = jest.fn();

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getHasUnsavedChanges: () => mockGetHasUnsavedChanges(),
}));

const mockSaveFile = jest.fn();

jest.mock('../handlers/save', () => ({ saveFile: () => mockSaveFile() }));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

import { toggleUnsavedChangedDialog } from './common';

describe('toggleUnsavedChangedDialog', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetHasUnsavedChanges.mockReturnValue(true);
    window.location.hash = '#/studio/beambox';
  });

  const answer = async (buttonIndex: number) => {
    const promise = toggleUnsavedChangedDialog();

    expect(mockPopUp).toHaveBeenCalledTimes(1);

    const { buttonLabels, callbacks, primaryButtonIndex } = mockPopUp.mock.calls[0][0];

    expect(buttonLabels).toEqual(['Save', "Don't Save", 'Cancel']);
    expect(primaryButtonIndex).toBe(0);
    callbacks[buttonIndex]();

    return promise;
  };

  it('resolves true right away when there is nothing to save', async () => {
    mockGetHasUnsavedChanges.mockReturnValue(false);

    await expect(toggleUnsavedChangedDialog()).resolves.toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('resolves true after a successful save', async () => {
    mockSaveFile.mockResolvedValue(true);

    await expect(answer(0)).resolves.toBe(true);
    expect(mockSaveFile).toHaveBeenCalledTimes(1);
  });

  it('resolves false when the save is cancelled or fails', async () => {
    mockSaveFile.mockResolvedValue(false);

    await expect(answer(0)).resolves.toBe(false);
  });

  it("resolves true for Don't Save and false for Cancel", async () => {
    await expect(answer(1)).resolves.toBe(true);
    mockPopUp.mockClear();
    await expect(answer(2)).resolves.toBe(false);
    expect(mockSaveFile).not.toHaveBeenCalled();
  });
});
